"""The read-only query engine, on synthetic fares. Spark is not required."""
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from app import query as query_module
from app.models import FlightObservation, ObservationStatus as Status
from app.query import EXAMPLES, QueryEngine, tables

STAMP = datetime(2026, 11, 1, 9, tzinfo=ZoneInfo("Asia/Kolkata"))


def record(price, status=Status.LIVE, airline="6E", demo=False):
    return FlightObservation(source_id="google-flights", parser_version="t", observed_at=STAMP, origin="DEL", destination="BOM",
        departure_date=(STAMP + timedelta(days=7)).date(), horizon_days=7, airline=airline, flight_number=f"{airline}-{price}",
        total_fare=Decimal(price) if status == Status.LIVE else None, status=status, is_demo=demo)


RECORDS = [record(5000), record(7000, airline="AI"), record(0, Status.MISSING), record(1, demo=True)]


@pytest.fixture
def engine():
    e = QueryEngine()
    e.load(1, lambda: RECORDS)
    return e


def test_tables_keep_missing_fares_null_and_drop_demo_rows():
    data = tables(RECORDS)
    assert len(data["observations"]) == 3
    assert [r[12] for r in data["observations"] if r[13] == "MISSING"] == [None]
    assert data["daily_fares"] == [("2026-11-01", "DEL-BOM", 7, 2, 1, 2, 6000.0, 5000.0)]
    assert {r[3]: r[4] for r in data["status_counts"]} == {"LIVE": 2, "MISSING": 1}


def test_select_returns_rows_on_sqlite(engine, monkeypatch):
    monkeypatch.setattr(query_module, "spark_available", lambda: False)
    result = engine.run("SELECT airline, total_fare FROM observations WHERE status = 'LIVE' ORDER BY total_fare")
    assert result["engine"] == "sqlite" and result["rows"] == [["6E", 5000.0], ["AI", 7000.0]]


@pytest.mark.parametrize("sql", [
    "DELETE FROM observations", "SELECT 1; DROP TABLE observations", "ATTACH 'x.db' AS x",
    "SELECT * FROM pragma_table_info('observations')", "SELECT load_extension('x')", "PRAGMA writable_schema = 1",
    "SELECT * FROM observations -- comment",
])
def test_anything_but_a_read_is_refused(engine, sql):
    with pytest.raises(ValueError):
        engine.run(sql, engine="sqlite")
    assert len(engine.run("SELECT * FROM observations", engine="sqlite")["rows"]) == 3


def test_row_limit_and_truncation(engine):
    result = engine.run("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 50) SELECT i FROM n", engine="sqlite", limit=10)
    assert len(result["rows"]) == 10 and result["truncated"]


def test_runaway_query_is_stopped(engine):
    with pytest.raises(ValueError, match="too long"):
        engine.run("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT COUNT(*) FROM n", engine="sqlite", timeout=0.2)


def test_spark_is_reported_missing_rather_than_faked(engine, monkeypatch):
    monkeypatch.setattr(query_module, "spark_available", lambda: False)
    with pytest.raises(RuntimeError, match="Spark"):
        engine.run("SELECT 1", engine="spark")


def test_new_store_version_reloads_tables(engine):
    engine.load(2, lambda: RECORDS[:1])
    assert len(engine.run("SELECT * FROM observations", engine="sqlite")["rows"]) == 1


@pytest.mark.parametrize("title,sql", EXAMPLES)
def test_every_example_runs(engine, title, sql):
    assert engine.run(sql, engine="sqlite")["columns"]
