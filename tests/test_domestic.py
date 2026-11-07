import asyncio
import copy
import csv
import io
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app import api, domestic, domestic_plan, domestic_collect, collect
from app.models import FlightObservation, ObservationStatus as Status
from app.refresh_airports import build_directory, parse_airports
from app.scrapers.base import AirfareScraper
from app.store import ObservationStore

STAMP = datetime(2026, 10, 28, 9, tzinfo=ZoneInfo("Asia/Kolkata"))


def quote(origin="DEL", destination="BOM", price="5000", stamp=STAMP, **extra):
    values = dict(source_id="google-flights", parser_version="test-1", observed_at=stamp,
                  origin=origin, destination=destination, departure_date=stamp.date()+timedelta(days=7),
                  horizon_days=7, airline="AI", flight_number="AI-1", total_fare=price)
    values.update(extra)
    return FlightObservation(**values)


@pytest.fixture
def small_directory(monkeypatch):
    value = {"schema_version": 1, "source": "OurAirports", "source_sha256": "test", "airports": [
        {"code": "DEL", "city": "New Delhi", "name": "Delhi airport"},
        {"code": "BOM", "city": "Mumbai", "name": "Mumbai airport"},
        {"code": "BLR", "city": "Bengaluru", "name": "Bengaluru airport"}]}
    monkeypatch.setattr(domestic, "directory", lambda: value)
    monkeypatch.setattr(domestic_plan, "directory", lambda: value)
    monkeypatch.setattr(domestic_collect, "directory", lambda: value)
    return value


def test_directory_contains_both_directions_without_inventing_service(small_directory):
    result = domestic.search_domestic([])
    assert result["total"] == 6
    assert {r["route"] for r in result["items"]} == {"DEL-BOM", "BOM-DEL", "DEL-BLR", "BLR-DEL", "BLR-BOM", "BOM-BLR"}
    assert all(r["collection_state"] == "NOT_COLLECTED" and r["lowest_fare"] is None for r in result["items"])
    assert result["data_mode"] == "empty" and result["snapshot_date"] is None


def test_latest_offer_prices_are_distinct_from_the_research_index(small_directory):
    records = [quote(price="1000"), quote(price="6000", stamp=STAMP+timedelta(hours=1)), quote(price="8000", flight_number="AI-2")]
    result = domestic.search_domestic(records, query="Delhi to Bombay")
    assert result["total"] == 1
    row = result["items"][0]
    assert row["route"] == "DEL-BOM" and row["lowest_fare"] == 6000 and row["fare"] == 7000
    assert row["collection_state"] == "OBSERVED" and row["index"] is None


def test_filters_ranking_mode_dates_and_nulls(small_directory):
    records = [quote(), quote("BOM", "DEL", "3000"), quote(price="10", is_demo=True, source_id="demo"),
               quote("BLR", "DEL", None, status=Status.MISSING),
               quote(price="1", stamp=STAMP-timedelta(days=1)),
               quote(price="2", horizon_days=15, departure_date=STAMP.date()+timedelta(days=15))]
    result = domestic.search_domestic(records, sort="quote-asc")
    assert result["items"][0]["route"] == "BOM-DEL" and result["items"][0]["lowest_fare"] == 3000
    assert domestic.search_domestic(records, origin="Bangalore", destination="Delhi")["items"][0]["collection_state"] == "NO_QUOTE"
    assert domestic.search_domestic(records, query="Mumbai to Delhi", max_fare=Decimal("3000"))["total"] == 1
    assert domestic.search_domestic(records, query="from Delhi", max_fare=Decimal("0"))["total"] == 0
    assert domestic.search_domestic(records, query="to delhi")["total"] == 2
    assert domestic.search_domestic(records, saved=[])["total"] == 0
    assert domestic.search_domestic(records, saved=["BOM-DEL"])["total"] == 1
    assert domestic.search_domestic(records, availability="uncollected")["total"] == 3
    assert domestic.search_domestic(records, airline="6E")["total"] == 0
    old = domestic.search_domestic(records, snapshot=(STAMP-timedelta(days=1)).date(), availability="observed")
    assert old["items"][0]["lowest_fare"] == 1


def test_current_missing_is_not_replaced_with_an_older_price(small_directory):
    result = domestic.search_domestic([quote(), quote("BLR", "DEL", None, stamp=STAMP+timedelta(days=1), status=Status.MISSING)])
    row = next(r for r in result["items"] if r["route"] == "DEL-BOM")
    assert row["lowest_fare"] is None and row["collection_state"] == "NOT_OBSERVED_ON_DATE"


@pytest.mark.parametrize("kwargs", [{"sort": "bad"}, {"availability": "bad"}, {"max_fare": Decimal("NaN")}, {"horizon": 9}, {"saved": ["DEL-XXX"]}, {"offset": -1}, {"limit": 0}])
def test_bad_filters_are_rejected(small_directory, kwargs):
    with pytest.raises(ValueError):
        domestic.search_domestic([], **kwargs)


def test_api_paginates_exports_all_matches_and_can_inspect_reverse_routes(small_directory, tmp_path, monkeypatch):
    path = tmp_path / "api.sqlite3"
    monkeypatch.setattr(api, "db_path", lambda: path)
    store = ObservationStore(path)
    store.insert_many([quote("BLR", "DEL")])
    client = TestClient(api.app)
    response = client.get("/api/domestic/routes?limit=2&offset=2")
    assert response.status_code == 200 and len(response.json()["items"]) == 2 and response.json()["total"] == 6
    assert "_all_rows" not in response.json()
    exported = client.get("/api/domestic/routes?limit=2&export=true")
    assert len(list(csv.reader(io.StringIO(exported.text.lstrip("\ufeff"))))) == 7
    assert client.get("/api/observations?route=BLR-DEL&observed_date=2026-10-28").json()["items"][0]["total_fare"] == "5000"
    assert client.get("/api/observations?route=BLR-DEL&observed_date=2026-10-27").json()["items"] == []
    assert client.get("/api/domestic/routes?max_fare=-1").status_code == 422
    assert client.get("/api/domestic/routes?limit=101").status_code == 422
    assert client.get("/api/domestic/routes?sort=invented").status_code == 422


def test_national_quotes_do_not_expand_the_fixed_index_basket(small_directory):
    from app.index import build_dashboard
    baseline = build_dashboard([quote()])
    result = build_dashboard([quote(), quote("BLR", "DEL", "9000", source_id="national-source"),
                              quote("BOM", "DEL", None, stamp=STAMP+timedelta(days=1), status=Status.MISSING)])
    assert result["summary"]["total_routes"] == 5
    assert "BLR-DEL" not in {r["route"] for r in result["routes"]}
    assert result == baseline


def airport_csv(rows):
    columns = ["id", "ident", "iso_country", "scheduled_service", "type", "iata_code", "name", "municipality", "latitude_deg", "longitude_deg", "iso_region"]
    output = io.StringIO()
    writer = csv.DictWriter(output, columns);writer.writeheader();writer.writerows(rows)
    return output.getvalue().encode()


def test_airport_import_filters_and_preserves_provenance(tmp_path):
    base = dict(id="1", ident="VIDP", iso_country="IN", scheduled_service="yes", type="large_airport", iata_code="DEL", name="Delhi airport", municipality="Delhi", latitude_deg="28.5", longitude_deg="77.1", iso_region="IN-DL")
    rows = [base, dict(base, id="2", ident="VOBL", iata_code="BLR"), dict(base, iata_code="XXX", type="closed"), dict(base, iso_country="US"), dict(base, scheduled_service="no")]
    source = tmp_path / "airports.csv";source.write_bytes(airport_csv(rows))
    output = tmp_path / "directory.json"
    payload = build_directory(source, output)
    assert len(payload["airports"]) == 2 and len(payload["source_sha256"]) == 64
    before = output.read_bytes()
    source.write_bytes(airport_csv([base, base]))
    with pytest.raises(ValueError):
        build_directory(source, output, replace=True)
    assert output.read_bytes() == before
    with pytest.raises(ValueError):
        parse_airports(b"bad,header\n1,2\n")


def test_real_directory_is_versioned_and_all_pair_counts_match():
    value = domestic.directory()
    n = len(value["airports"])
    assert n >= 100 and len(value["source_sha256"]) == 64
    assert domestic.catalog_config()["candidate_pairs"] == n*(n-1)
    assert domestic.known_route("BLR-DEL") and not domestic.known_route("DEL-DEL")


def test_planning_respects_existing_attempts_and_shared_budget(small_directory):
    plan = domestic_plan.plan_collection([], STAMP.date(), routes=["BLR-DEL", "BOM-DEL"], horizons=[7])
    assert [r["route"] for r in plan["items"]] == ["BLR-DEL", "BOM-DEL"]
    records = [quote(stamp=STAMP+timedelta(seconds=i)) for i in range(49)]
    assert len(domestic_plan.plan_collection(records, STAMP.date(), routes=["BLR-DEL", "BOM-DEL"], horizons=[7])["items"]) == 1
    records.append(quote(stamp=STAMP+timedelta(seconds=50)))
    assert domestic_plan.plan_collection(records, STAMP.date())["items"] == []
    with pytest.raises(ValueError):
        domestic_plan.plan_collection([], STAMP.date(), routes=["DEL-XXX"])
    with pytest.raises(ValueError):
        domestic_plan.plan_collection([], STAMP.date(), max_searches=26)


def test_reverse_and_balanced_strategies_are_bounded(small_directory):
    reverse = domestic_plan.plan_collection([], STAMP.date(), strategy="reverse-first", horizons=[7])
    assert reverse["items"][0]["route"] == "BOM-DEL"
    balanced = domestic_plan.plan_collection([], STAMP.date(), strategy="balanced", horizons=[7])
    assert len({r["origin"] for r in balanced["items"][:3]}) == 3


def test_plans_filter_adapter_capability_without_shrinking_the_catalogue(small_directory):
    result = domestic_plan.plan_collection([], STAMP.date(), strategy="balanced", horizons=[7], supported_airports={"DEL", "BLR"})
    assert {i["route"] for i in result["items"]} == {"DEL-BLR", "BLR-DEL"}
    assert result["unsupported_airports"] == ["BOM"]
    assert domestic.search_domestic([])["total"] == 6
    assert domestic_plan.plan_collection([], STAMP.date(), supported_airports=set())["items"] == []
    with pytest.raises(ValueError, match="unsupported"):
        domestic_plan.plan_collection([], STAMP.date(), routes=["BOM-DEL"], supported_airports={"DEL", "BLR"})


def test_balanced_plans_prioritize_never_attempted_cells_and_stop_on_source_errors(small_directory):
    initial = domestic_plan.plan_collection([], STAMP.date(), strategy="balanced", horizons=[7], max_searches=1)
    item = initial["items"][0]
    old = quote(item["origin"], item["destination"], stamp=STAMP-timedelta(days=1))
    following = domestic_plan.plan_collection([old], STAMP.date(), strategy="balanced", horizons=[7], max_searches=1)
    assert following["items"][0]["route"] != item["route"]
    error = quote(price=None, status=Status.ACCESS_RESTRICTED)
    suppressed = domestic_plan.plan_collection([error], STAMP.date())
    assert suppressed["items"] == [] and suppressed["suppressed_due_to_source_errors"]


class FakeSource(AirfareScraper):
    source_id = "google-flights"
    parser_version = "fake-1"
    def __init__(self, statuses):
        self.statuses = iter(statuses)
        self.calls = []
    async def collect(self, request):
        self.calls.append(request)
        status = next(self.statuses)
        return [quote(request.origin, request.destination, "5000" if status == Status.LIVE else None, stamp=request.observed_at,
                      departure_date=request.departure_date, horizon_days=(request.departure_date-request.observed_at.date()).days, status=status)]


@pytest.fixture
def clock(monkeypatch):
    state = {"now": STAMP, "waits": []}
    class Clock:
        @staticmethod
        def now(tz): return state["now"]
    async def sleep(seconds):
        state["waits"].append(seconds);state["now"] += timedelta(seconds=seconds)
    monkeypatch.setattr(domestic_collect, "datetime", Clock)
    monkeypatch.setattr(domestic_collect.asyncio, "sleep", sleep)
    return state


def test_plan_execution_is_paced_preserved_and_idempotent(small_directory, clock, tmp_path):
    plan = domestic_plan.plan_collection([], STAMP.date(), routes=["BLR-DEL", "BOM-DEL"], horizons=[7])
    store = ObservationStore(tmp_path / "collection.sqlite3")
    source = FakeSource([Status.LIVE, Status.MISSING])
    assert asyncio.run(domestic_collect.execute_plan(plan, source, store)) == 2
    assert clock["waits"] == [4] and len(source.calls) == 2
    assert asyncio.run(domestic_collect.execute_plan(plan, FakeSource([]), store)) == 0
    assert store.count() == 2
    assert domestic_collect.plan_complete(plan, store.list_observations())


def test_discovery_completion_requires_attempts_but_not_invented_quotes(small_directory):
    plan = domestic_plan.plan_collection([], STAMP.date(), routes=["BLR-DEL", "BOM-DEL"], horizons=[7])
    first = quote("BLR", "DEL", None, status=Status.MISSING)
    assert not domestic_collect.plan_complete(plan, [first])
    second = quote("BOM", "DEL", None, status=Status.SOLD_OUT)
    assert domestic_collect.plan_complete(plan, [first, second])
    for status in (Status.PARSER_ERROR, Status.ACCESS_RESTRICTED, Status.SOURCE_UNAVAILABLE, Status.INVALID):
        error = quote("BOM", "DEL", None, status=status)
        assert not domestic_collect.plan_complete(plan, [first, error])
        assert not domestic_collect.plan_complete(plan, [first, second, error])


def test_plan_stops_on_source_errors_and_midnight(small_directory, clock, tmp_path):
    plan = domestic_plan.plan_collection([], STAMP.date(), routes=["BLR-DEL", "BOM-DEL", "DEL-BLR"], horizons=[7])
    store = ObservationStore(tmp_path / "errors.sqlite3")
    source = FakeSource([Status.ACCESS_RESTRICTED, Status.SOURCE_UNAVAILABLE])
    assert asyncio.run(domestic_collect.execute_plan(plan, source, store)) == 2
    clock["now"] = STAMP.replace(hour=23, minute=59, second=58)
    source = FakeSource([Status.LIVE])
    assert asyncio.run(domestic_collect.execute_plan(plan, source, ObservationStore(tmp_path / "midnight.sqlite3"))) == 1


def test_execution_rechecks_budget_after_a_plan_was_created(small_directory, clock, tmp_path):
    plan = domestic_plan.plan_collection([], STAMP.date(), routes=["BLR-DEL", "BOM-DEL"], horizons=[7])
    store = ObservationStore(tmp_path / "budget.sqlite3")
    store.insert_many([quote(stamp=STAMP+timedelta(microseconds=i)) for i in range(49)])
    source = FakeSource([Status.LIVE])
    assert asyncio.run(domestic_collect.execute_plan(plan, source, store)) == 1
    assert len(domestic_plan.daily_attempts(store.list_observations(), STAMP.date())) == 50


def test_stale_or_malformed_plans_fail_before_requests(small_directory, clock, tmp_path):
    plan = domestic_plan.plan_collection([], STAMP.date(), routes=["BLR-DEL"], horizons=[7])
    store = ObservationStore(tmp_path / "invalid.sqlite3")
    for change in [dict(planned_date="2026-10-27"), dict(directory_sha256="changed"), dict(items=[{}])]:
        broken = {**copy.deepcopy(plan), **change}
        with pytest.raises(ValueError):
            asyncio.run(domestic_collect.execute_plan(broken, FakeSource([]), store))
    assert store.count() == 0
