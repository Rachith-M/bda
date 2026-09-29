import asyncio
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from app.index import build_dashboard
from app.import_csv import load_csv
from app.models import FlightObservation, ObservationStatus
from app.scrapers.base import SearchRequest
from app.scrapers.demo import MockAirfareScraper
from app.scrapers.otas.aeronpay import AeronPayScraper
from app.store import ObservationStore


STAMP = datetime(2026, 9, 1, 9, tzinfo=ZoneInfo("Asia/Kolkata"))


def make_observation(*, day=STAMP, fare=Decimal("5000"), status=ObservationStatus.LIVE):
    return FlightObservation(
        source_id="test", parser_version="1", observed_at=day,
        origin="DEL", destination="BOM", departure_date=day.date() + timedelta(days=7),
        horizon_days=7, airline="Example Air", flight_number="EA-101",
        total_fare=fare, status=status,
    )


def test_live_and_missing_fares_have_distinct_rules():
    with pytest.raises(ValueError):
        make_observation(fare=Decimal("0"))
    with pytest.raises(ValueError):
        make_observation(fare=Decimal("5000"), status=ObservationStatus.SOLD_OUT)
    assert make_observation(fare=None, status=ObservationStatus.SOLD_OUT).total_fare is None


def test_demo_source_is_repeatable_and_labeled():
    scraper = MockAirfareScraper()
    request = SearchRequest(origin="DEL", destination="BOM", departure_date=STAMP.date() + timedelta(days=7), observed_at=STAMP)
    first = asyncio.run(scraper.collect(request))
    second = asyncio.run(scraper.collect(request))
    assert first == second
    assert len(first) == 3
    assert all(item.is_demo and item.source_id == "demo-simulator" for item in first)


def test_store_is_idempotent_and_index_uses_valid_quotes_only(tmp_path):
    store = ObservationStore(tmp_path / "test.sqlite3")
    first = make_observation()
    second = make_observation(day=STAMP + timedelta(days=1), fare=Decimal("5500"))
    missing = make_observation(day=STAMP + timedelta(days=2), fare=None, status=ObservationStatus.SOLD_OUT)
    assert store.insert_many([first, second, missing]) == 3
    assert store.insert_many([first, second, missing]) == 0
    result = build_dashboard(store.list_observations(), horizon=7, route="DEL-BOM")
    assert [point["index"] for point in result["trend"]] == [100.0, 110.0]
    assert result["summary"]["index"] == 110.0
    assert result["summary"]["coverage"] == 1


def test_live_index_never_includes_demo_observations():
    demo = make_observation().model_copy(update={"is_demo": True})
    live = make_observation(day=STAMP + timedelta(days=1), fare=Decimal("6000"))
    result = build_dashboard([demo, live], horizon=7, route="DEL-BOM")
    assert result["data_mode"] == "live"
    assert result["reference_date"] == "2026-09-02"
    assert [point["index"] for point in result["trend"]] == [100.0]


def test_csv_import_validates_every_row_before_storage(tmp_path):
    path = tmp_path / "fares.csv"
    path.write_text(
        "observed_at,origin,destination,departure_date,horizon_days,airline,total_fare,status\n"
        "2026-09-01T09:00:00+05:30,DEL,BOM,2026-09-08,7,Example Air,5000,LIVE\n"
        "2026-09-02T09:00:00+05:30,DEL,BOM,2026-09-09,7,Example Air,0,LIVE\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="line 3"):
        load_csv(path, source_id="test-source", parser_version="csv-1", is_demo=False)
    store = ObservationStore(tmp_path / "isolated.sqlite3")
    assert store.count() == 0
    path.write_text(
        "observed_at,origin,destination,departure_date,horizon_days,airline,total_fare,status\n"
        "2026-09-01T09:00:00+05:30,DEL,BOM,2026-09-08,7,Example Air,5000,LIVE\n",
        encoding="utf-8",
    )
    records = load_csv(path, source_id="test-source", parser_version="csv-1", is_demo=False)
    assert len(records) == 1 and not records[0].is_demo
    assert store.insert_many(records) == 1


def test_aeronpay_parser_maps_regular_direct_inr_offer():
    request = SearchRequest(origin="DEL", destination="BOM", departure_date=STAMP.date() + timedelta(days=7), observed_at=STAMP)
    offer = {
        "source": "IndiGo", "fare_type": "RegularFare",
        "segments": [{
            "flight_number": "449", "airline_code": "6E", "airline_name": "IndiGo",
            "flight_class": "Saver", "origin": {"airport_code": "DEL", "departure_time": "2026-09-08 05:00:00"},
            "destination": {"airport_code": "BOM"},
        }],
        "fare": {"currency": "INR", "basefare": 4662, "tax_and_surcharges": 915, "total_fare": 5577},
    }
    senior = dict(offer, fare_type="SeniorFare")
    result = AeronPayScraper("test-id", "test-secret").parse_response(request, {"status": "SUCCESS", "data": {"result": [offer, senior]}})
    assert len(result) == 1
    assert result[0].flight_number == "6E-449"
    assert result[0].total_fare == Decimal("5577")
    assert result[0].taxes == Decimal("915")
    assert not result[0].is_demo


def test_new_airline_does_not_create_false_price_drop():
    baseline = make_observation(fare=Decimal("5000"))
    later = make_observation(day=STAMP + timedelta(days=1), fare=Decimal("5500"))
    newly_seen_airline = later.model_copy(update={
        "airline": "New Airline", "flight_number": "NA-102", "total_fare": Decimal("1000"),
    })
    result = build_dashboard([baseline, later, newly_seen_airline], horizon=7, route="DEL-BOM")
    assert [point["index"] for point in result["trend"]] == [100.0, 110.0]
