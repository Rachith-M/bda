"""Read-only SQL over the live observation store, with Spark SQL when available.

The same four tables are given to either engine, built fresh from the store:
observations, daily_fares, status_counts and festivals. Queries are validated as
one SELECT; SQLite additionally runs under an authorizer that allows reads only.
"""

from __future__ import annotations

import os
import shutil
import sqlite3
import threading
import time
from collections import Counter, defaultdict
from statistics import median

from app.insights import festivals
from app.models import FlightObservation
from app.spark_query import MAX_ROWS, validate_sql

COLUMNS = {
    "observations": [("source_id", "string"), ("observed_date", "date"), ("observed_at", "timestamp"), ("route", "string"),
                     ("origin", "string"), ("destination", "string"), ("departure_date", "date"), ("departure_weekday", "string"),
                     ("horizon_days", "int"), ("airline", "string"), ("flight_number", "string"), ("cabin", "string"),
                     ("total_fare", "double"), ("status", "string")],
    "daily_fares": [("observed_date", "date"), ("route", "string"), ("horizon_days", "int"), ("quote_count", "int"),
                    ("source_count", "int"), ("airline_count", "int"), ("median_fare_inr", "double"), ("lowest_fare_inr", "double")],
    "status_counts": [("observed_date", "date"), ("route", "string"), ("horizon_days", "int"), ("status", "string"),
                      ("observation_count", "int")],
    "festivals": [("festival_id", "string"), ("name", "string"), ("festival_date", "date"), ("window_start", "date"),
                  ("window_end", "date")],
}
EXAMPLES = [
    ("Cheapest airline on each route",
     "SELECT route, airline, COUNT(*) AS fares, ROUND(AVG(total_fare)) AS average_fare\nFROM observations\nWHERE status = 'LIVE' AND route IN ('DEL-BOM', 'DEL-BLR', 'BOM-BLR', 'DEL-CCU', 'BLR-HYD')\n"
     "GROUP BY route, airline\nORDER BY route, average_fare"),
    ("Diwali departures against the rest of November",
     "SELECT o.route,\n       ROUND(AVG(CASE WHEN o.departure_date BETWEEN f.window_start AND f.window_end THEN o.total_fare END)) AS diwali_fare,\n"
     "       ROUND(AVG(CASE WHEN o.departure_date NOT BETWEEN f.window_start AND f.window_end THEN o.total_fare END)) AS other_fare\n"
     "FROM observations o JOIN festivals f ON f.festival_id = 'diwali'\n"
     "WHERE o.status = 'LIVE' AND o.horizon_days = 7 AND o.departure_date BETWEEN '2026-10-25' AND '2026-11-30'\n  AND o.route IN ('DEL-BOM', 'DEL-BLR', 'BOM-BLR', 'DEL-CCU', 'BLR-HYD')\nGROUP BY o.route\nORDER BY o.route"),
    ("How fares rise as departure approaches",
     "SELECT horizon_days, ROUND(AVG(median_fare_inr)) AS typical_fare, COUNT(*) AS days\nFROM daily_fares\nWHERE route = 'DEL-BOM'\n"
     "GROUP BY horizon_days\nORDER BY horizon_days DESC"),
    ("Cheapest day of the week to fly",
     "SELECT departure_weekday, ROUND(AVG(total_fare)) AS average_fare, COUNT(*) AS fares\nFROM observations\n"
     "WHERE status = 'LIVE' AND horizon_days = 15\nGROUP BY departure_weekday\nORDER BY average_fare"),
    ("Days when searches came back empty",
     "SELECT observed_date, SUM(observation_count) AS results\nFROM status_counts\nWHERE status <> 'LIVE'\n"
     "GROUP BY observed_date\nORDER BY observed_date DESC"),
]


def tables(records: list[FlightObservation]) -> dict[str, list[tuple]]:
    rows = []
    for r in records:
        if r.is_demo:
            continue
        rows.append((r.source_id, r.observed_at.date().isoformat(), r.observed_at.isoformat(), f"{r.origin}-{r.destination}",
                     r.origin, r.destination, r.departure_date.isoformat(), r.departure_date.strftime("%a"), r.horizon_days,
                     r.airline, r.flight_number, r.cabin, float(r.total_fare) if r.total_fare is not None else None, r.status.value))
    groups: dict[tuple, list[tuple]] = defaultdict(list)
    statuses: Counter = Counter()
    for row in rows:
        statuses[(row[1], row[3], row[8], row[13])] += 1
        if row[13] == "LIVE":
            groups[(row[1], row[3], row[8])].append(row)
    daily = [(d, route, h, len(v), len({x[0] for x in v}), len({x[9] for x in v}),
              float(median(x[12] for x in v)), min(x[12] for x in v)) for (d, route, h), v in sorted(groups.items())]
    status = [(*key, count) for key, count in sorted(statuses.items())]
    fest = [(f["id"], f["name"], f["date"].isoformat(), f["start"].isoformat(), f["end"].isoformat()) for f in festivals()]
    return {"observations": rows, "daily_fares": daily, "status_counts": status, "festivals": fest}


def spark_available() -> bool:
    try:
        import pyspark  # noqa: F401
    except ImportError:
        return False
    return bool(os.getenv("JAVA_HOME") or shutil.which("java"))


class QueryEngine:
    """Holds one loaded copy of the tables per store version."""

    def __init__(self):
        self._lock = threading.Lock()
        self._version = None
        self._sqlite: sqlite3.Connection | None = None
        self._spark = None
        self._spark_version = None
        self._data: dict[str, list[tuple]] | None = None

    def load(self, version, records_factory) -> None:
        if version != self._version:
            self._data = tables(records_factory())
            self._sqlite = None
            self._version = version

    def _sqlite_conn(self) -> sqlite3.Connection:
        if self._sqlite is None:
            conn = sqlite3.connect(":memory:", check_same_thread=False)
            for name, cols in COLUMNS.items():
                kind = {"int": "INTEGER", "double": "REAL"}
                conn.execute(f"CREATE TABLE {name} ({', '.join(f'{c} {kind.get(t, 'TEXT')}' for c, t in cols)})")
                conn.executemany(f"INSERT INTO {name} VALUES ({','.join('?' * len(cols))})", self._data[name])
            conn.commit()
            allowed = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION, sqlite3.SQLITE_RECURSIVE}
            conn.set_authorizer(lambda action, *_: sqlite3.SQLITE_OK if action in allowed else sqlite3.SQLITE_DENY)
            self._sqlite = conn
        return self._sqlite

    def _spark_session(self):
        from pyspark.sql import SparkSession, types as T
        if self._spark is None:
            self._spark = (SparkSession.builder.master("local[2]").appName("aerostat-query")
                           .config("spark.sql.session.timeZone", "Asia/Kolkata").config("spark.ui.enabled", "false")
                           .config("spark.driver.memory", "1g").getOrCreate())
        if self._spark_version != self._version:
            kinds = {"string": T.StringType(), "int": T.IntegerType(), "double": T.DoubleType(), "date": T.StringType(), "timestamp": T.StringType()}
            for name, cols in COLUMNS.items():
                schema = T.StructType([T.StructField(c, kinds[t]) for c, t in cols])
                frame = self._spark.createDataFrame(self._data[name], schema)
                for c, t in cols:
                    if t == "date":
                        frame = frame.withColumn(c, frame[c].cast("date"))
                    elif t == "timestamp":
                        frame = frame.withColumn(c, frame[c].cast("timestamp"))
                frame.cache().createOrReplaceTempView(name)
            self._spark_version = self._version
        return self._spark

    def run(self, sql: str, *, engine: str = "auto", limit: int = 200, timeout: float = 20.0) -> dict:
        cleaned = validate_sql(sql)
        limit = max(1, min(int(limit), MAX_ROWS))
        if engine not in {"auto", "spark", "sqlite"}:
            raise ValueError("Choose the spark or sqlite engine")
        use = "spark" if engine == "spark" or engine == "auto" and spark_available() else "sqlite"
        if use == "spark" and not spark_available():
            raise RuntimeError("Spark is not installed here: it needs PySpark and Java")
        started = time.perf_counter()
        with self._lock:
            if use == "spark":
                frame = self._spark_session().sql(cleaned)
                columns = frame.columns
                rows = [list(r) for r in frame.limit(limit + 1).collect()]
            else:
                conn = self._sqlite_conn()
                deadline = started + timeout
                conn.set_progress_handler(lambda: int(time.perf_counter() > deadline), 10000)
                try:
                    cursor = conn.execute(cleaned)
                    columns = [c[0] for c in cursor.description or []]
                    rows = [list(r) for r in cursor.fetchmany(limit + 1)]
                except sqlite3.DatabaseError as exc:
                    raise ValueError("The query took too long" if "interrupted" in str(exc) else str(exc)) from None
                finally:
                    conn.set_progress_handler(None, 0)
        plain = [[v.isoformat() if hasattr(v, "isoformat") else float(v) if type(v).__name__ == "Decimal" else v for v in r]
                 for r in rows[:limit]]
        return {"engine": use, "columns": columns, "rows": plain, "truncated": len(rows) > limit,
                "elapsed_ms": round(1000 * (time.perf_counter() - started))}


def schema() -> dict:
    return {"tables": [{"name": n, "columns": [{"name": c, "type": t} for c, t in cols]} for n, cols in COLUMNS.items()],
            "examples": [{"title": t, "sql": s} for t, s in EXAMPLES], "spark_available": spark_available(), "max_rows": MAX_ROWS}
