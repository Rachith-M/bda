"""Read-only SQL querying of the Spark analytics Parquet output.

Used by the "Query" tab: the API passes a SELECT statement and gets rows back.
Views available: observations, daily_fares, status_counts.
"""

from __future__ import annotations

import argparse
import re
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

VIEWS = ("observations", "daily_fares", "status_counts")
MAX_ROWS = 1000
_FORBIDDEN = re.compile(
    r"\b(insert|update|delete|drop|create|alter|truncate|merge|replace|grant|revoke|"
    r"call|set|load|copy|export|refresh|cache|uncache|add|use|msck|analyze)\b",
    re.IGNORECASE,
)
_FILE_READ = re.compile(r"\b(parquet|json|csv|orc|text|avro|jdbc|delta)\s*\.", re.IGNORECASE)

_spark = None
_loaded_dir: Path | None = None


def validate_sql(sql: str) -> str:
    """Return the cleaned query or raise ValueError if it is not a safe SELECT."""
    cleaned = sql.strip().rstrip(";").strip()
    if not cleaned:
        raise ValueError("Query is empty")
    if ";" in cleaned:
        raise ValueError("Only one statement is allowed")
    if "`" in cleaned or _FILE_READ.search(cleaned):
        raise ValueError("Reading files directly is not allowed; use the listed views")
    if "--" in cleaned or "/*" in cleaned:
        raise ValueError("Comments are not allowed")
    if not re.match(r"^(select|with)\b", cleaned, re.IGNORECASE):
        raise ValueError("Only SELECT queries are allowed")
    if _FORBIDDEN.search(cleaned):
        raise ValueError("Query contains a keyword that is not allowed")
    return cleaned


def _get_spark(analytics_dir: Path):
    """Create one Spark session, and (re)register the Parquet views."""
    global _spark, _loaded_dir
    try:
        from pyspark.sql import SparkSession
    except ImportError as exc:
        raise RuntimeError('Install the analytics extra: pip install -e ".[analytics]"') from exc
    analytics_dir = Path(analytics_dir).resolve()
    if _spark is None:
        _spark = (SparkSession.builder.master("local[2]")
                  .appName("airfare-query-tab")
                  .config("spark.sql.session.timeZone", "Asia/Kolkata")
                  .config("spark.ui.enabled", "false")
                  .getOrCreate())
    if _loaded_dir != analytics_dir:
        for view in VIEWS:
            folder = analytics_dir / view
            if not folder.exists():
                raise ValueError(f"Missing {folder}. Run: python -m app.spark_analytics")
            _spark.read.parquet(str(folder)).createOrReplaceTempView(view)
        _loaded_dir = analytics_dir
    return _spark


def _plain(value):
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return value


def run_query(sql: str, analytics_dir: Path = Path("data/spark-analytics"), limit: int = 200) -> dict:
    """Run a validated SELECT and return {columns, rows, truncated}."""
    cleaned = validate_sql(sql)
    limit = max(1, min(int(limit), MAX_ROWS))
    spark = _get_spark(analytics_dir)
    frame = spark.sql(cleaned).limit(limit + 1)
    rows = frame.collect()
    truncated = len(rows) > limit
    rows = rows[:limit]
    return {
        "columns": frame.columns,
        "rows": [[_plain(v) for v in row] for row in rows],
        "truncated": truncated,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sql")
    parser.add_argument("--analytics-dir", type=Path, default=Path("data/spark-analytics"))
    parser.add_argument("--limit", type=int, default=20)
    args = parser.parse_args()
    result = run_query(args.sql, args.analytics_dir, args.limit)
    print(result["columns"])
    for row in result["rows"]:
        print(row)


if __name__ == "__main__":
    main()
