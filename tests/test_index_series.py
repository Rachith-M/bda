"""The source-specific index series of ADR-051, on synthetic fares."""
from datetime import date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app import api
from app.config import INDEX_SERIES, PRIMARY_SOURCE, ROUTES
from app.index import build_dashboard, index_sources
from app.models import FlightObservation, ObservationStatus as Status
from app.store import ObservationStore

IST = ZoneInfo("Asia/Kolkata")
OLD = "google-flights"
START, END = INDEX_SERIES[PRIMARY_SOURCE]["base"]
PAIRS = [(r["origin"], r["destination"]) for r in ROUTES]


def fare(day, price, pair=PAIRS[0], source=PRIMARY_SOURCE, airline="6E", horizon=7, demo=False):
    return FlightObservation(source_id=source, parser_version="t", observed_at=datetime(day.year, day.month, day.day, 9, tzinfo=IST),
        origin=pair[0], destination=pair[1], departure_date=day + timedelta(days=horizon), horizon_days=horizon, airline=airline,
        flight_number=f"{airline}-1", total_fare=Decimal(price), is_demo=demo)


def week(price=5000, pairs=PAIRS, **extra):
    return [fare(START + timedelta(days=i), price, pair, **extra) for i in range(7) for pair in pairs]


def view(records, **extra):
    return build_dashboard(records, source=PRIMARY_SOURCE, **extra)


def test_base_is_a_full_week_not_its_first_day():
    prices = [4000, 9000, 6000, 6000, 6000, 6000, 6000]
    result = view([fare(START + timedelta(days=i), p) for i, p in enumerate(prices)] + [fare(END + timedelta(days=1), 6000)], route="DEL-BOM")
    assert (result["base_start"], result["base_end"]) == (START.isoformat(), END.isoformat())
    assert result["trend"][-1]["index"] == 100, "4000 and 9000 average to 6000 geometrically"
    assert result["trend"][0]["index"] == pytest.approx(66.7)


def test_a_window_without_fares_in_the_base_week_starts_at_its_first_day():
    later = date(2027, 1, 1)
    # A manual search before the scheduled start must not become the base.
    manual = [fare(START, 20000, p, horizon=1) for p in PAIRS]
    result = view(manual + week() + [fare(later, 8000, p, horizon=1) for p in PAIRS] + [fare(later + timedelta(days=7), 8800, p, horizon=1) for p in PAIRS], horizon=1)
    assert [p["index"] for p in result["trend"]] == [100, 110]
    assert result["base_start"] == result["base_end"] == later.isoformat()
    dates = {h["horizon"]: h["date"] for h in result["horizons"]}
    assert dates[7] == END.isoformat() and dates[1] == (later + timedelta(days=7)).isoformat() and dates[15] is None


def test_a_missing_route_is_estimated_and_reported():
    day = END + timedelta(days=1)
    # The missing route stood at 200 and the others rise by a tenth.
    records = week(pairs=PAIRS[1:]) + [fare(START + timedelta(days=i), 5000, PAIRS[0]) for i in range(6)] + [fare(END, 10000, PAIRS[0])]
    before = view(records)["trend"][-1]
    after = view(records + [fare(day, 5500, p) for p in PAIRS[1:]])
    assert (after["trend"][-1]["coverage"], after["trend"][-1]["estimated"]) == (4, 1)
    assert after["trend"][-1]["index"] == pytest.approx(before["index"] * 1.1, abs=.1)
    assert after["routes"][0]["fare"] is None and after["routes"][0]["index"] is None, "An estimate is never shown as a fare"


def test_an_old_value_is_not_carried_for_ever():
    day = END + timedelta(days=11)
    point = view(week() + [fare(day, 5500, p) for p in PAIRS[1:]])["trend"][-1]
    assert (point["coverage"], point["estimated"]) == (4, 0)


def test_too_few_routes_publish_no_index():
    day = END + timedelta(days=1)
    result = view(week() + [fare(day, 9000, p) for p in PAIRS[:2]])
    assert result["latest_date"] == END.isoformat() and result["latest_collection_has_no_index"]


def test_earlier_fares_and_other_sources_stay_out():
    records = week()
    extra = [fare(START - timedelta(days=1), 1, p) for p in PAIRS] + [fare(END, 1, p, source=OLD) for p in PAIRS]
    assert view(records + extra) == view(records)


def test_the_earlier_series_keeps_its_first_day_method():
    records = [fare(date(2026, 9, 29), 5000, p, source=OLD) for p in PAIRS] + [fare(date(2026, 9, 30), 6000, p, source=OLD) for p in PAIRS[:1]]
    result = build_dashboard(records, source=OLD)
    assert [(p["index"], p["coverage"], p["estimated"]) for p in result["trend"]] == [(100, 5, 0), (120, 1, 0)]


@pytest.mark.parametrize("share,expected", [(3, ["AI"]), (1, [])])
def test_a_major_airline_that_disappears_is_named(share, expected):
    other = [fare(START + timedelta(days=i), 5000, p, airline="AI") for i in range(6) for p in PAIRS[:share]]
    # One route in six days is six of 41 quotes; make the small airline smaller still.
    other = other if share > 1 else other[:2]
    assert view(week() + other)["missing_airlines"] == expected


def test_source_choice_and_api(tmp_path, monkeypatch):
    monkeypatch.setenv("AIRFARE_DB_PATH", str(tmp_path / "t.sqlite3"))
    store, client = ObservationStore(tmp_path / "t.sqlite3"), TestClient(api.app)
    store.insert_many([fare(START, 5000, p, source="demo-simulator", demo=True) for p in PAIRS])
    demo = client.get("/api/dashboard").json()
    assert demo["source"] is None and demo["index_sources"] == [] and demo["data_mode"] == "demo"
    store.insert_many([fare(START, 5000, p, source=OLD) for p in PAIRS])
    assert client.get("/api/dashboard").json()["source"] == OLD, "Until the primary source has fares, use what exists"
    store.insert_many(week())
    assert index_sources(store.list_observations()) == [PRIMARY_SOURCE, OLD]
    assert client.get("/api/dashboard").json()["source"] == PRIMARY_SOURCE
    assert client.get("/api/dashboard?source=google-flights").json()["source"] == OLD
    assert client.get("/api/dashboard?source=unknown").status_code == 422
