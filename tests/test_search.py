import asyncio
import hashlib
from datetime import date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.api import app
from app.index import build_dashboard
from app.models import FlightObservation, ObservationStatus
from app.search import CollectionPlan, collect_plan, search_config, search_quotes
from app.store import ObservationStore

STAMP = datetime(2026, 9, 1, 9, tzinfo=ZoneInfo("Asia/Kolkata"))


def obs(**changes):
    values = dict(source_id="test", parser_version="1", observed_at=STAMP, origin="DEL", destination="BOM",
                  departure_date=STAMP.date()+timedelta(days=7), horizon_days=7, airline="AI",
                  flight_number="AI-1", total_fare=Decimal("5000"))
    values.update(changes)
    return FlightObservation(**values)


def test_exact_search_no_route_horizon_date_or_source_substitution():
    row = obs()
    assert search_quotes([row], route="DEL-BOM", snapshot=STAMP.date())["items"][0]["total_fare"] == "5000"
    for changes in ({"route":"BOM-DEL"}, {"horizon":21}, {"snapshot":date(2026, 9, 2)}, {"source":"other"}, {"airline":"6E"}):
        params = dict(route="DEL-BOM", snapshot=STAMP.date());params.update(changes)
        result = search_quotes([row], **params)
        assert result["state"] == "NOT_COLLECTED"
        assert result["items"] == []


def test_no_quote_is_distinct_from_uncollected_and_zero():
    missing = obs(status=ObservationStatus.SOLD_OUT, total_fare=None)
    result = search_quotes([missing], route="DEL-BOM")
    assert result["state"] == "NO_QUOTE"
    assert result["items"][0]["total_fare"] is None
    assert result["items"][0]["status"] == "SOLD_OUT"


def test_latest_offer_withdrawal_wins_without_destroying_history(tmp_path):
    first = obs()
    withdrawn = obs(observed_at=STAMP+timedelta(hours=1), status=ObservationStatus.SOLD_OUT, total_fare=None)
    store = ObservationStore(tmp_path/"quotes.sqlite3")
    store.insert_many([first, withdrawn])
    result = search_quotes(store.list_observations(), route="DEL-BOM")
    assert result["state"] == "NO_QUOTE"
    assert len(result["items"]) == 1
    assert store.count() == 2


def test_conditions_are_recorded_and_not_deduplicated_together(tmp_path):
    rows = [obs(), obs(baggage_included="15 kg", refund_or_change_terms="Nonrefundable",
                      discount_or_payment_condition="Specific card", price_basis="TOTAL_PAYABLE")]
    store = ObservationStore(tmp_path/"quotes.sqlite3")
    assert store.insert_many(rows) == 2
    result = search_quotes(store.list_observations(), route="DEL-BOM")
    assert len({r["comparison_group"] for r in result["items"]}) == 2
    assert any("conditions are incomplete" in w for w in result["items"][0]["warnings"])
    assert all("raw_payload" not in r for r in result["items"])


def test_legacy_defaults_preserve_ids_and_archive_import(tmp_path):
    row = obs()
    legacy_fields = (row.source_id,row.observed_at.isoformat(),row.origin,row.destination,row.departure_date.isoformat(),row.airline,row.flight_number,row.fare_family)
    original_id = hashlib.sha256("|".join(legacy_fields).encode()).hexdigest()
    assert ObservationStore.observation_id(row) == original_id
    legacy = row.model_dump(exclude={"ticket_type","passengers","stops","baggage_included","refund_or_change_terms","discount_or_payment_condition","price_basis"})
    loaded = FlightObservation.model_validate(legacy)
    assert loaded.condition_key() == (None,None,None,"DISPLAYED_TOTAL")
    store = ObservationStore(tmp_path/"quotes.sqlite3")
    assert store.insert_many([row]) == 1
    assert store.insert_many([loaded]) == 0


def test_live_search_excludes_demo_even_if_demo_is_newer():
    live = obs()
    demo = obs(is_demo=True, observed_at=STAMP+timedelta(days=1),departure_date=live.departure_date+timedelta(days=1))
    result = search_quotes([live,demo],route="DEL-BOM")
    assert result["snapshot_date"] == STAMP.date()
    assert result["data_mode"] == "live"


def test_indian_observation_day_and_horizon_are_exact():
    # 23:30 UTC is 05:00 IST on the following date. Preserve the legacy
    # model's horizon validation, but do not silently accept a mismatched trip.
    utc = STAMP.replace(hour=23,minute=30,tzinfo=ZoneInfo("UTC"))
    row = obs(observed_at=utc)
    assert search_quotes([row],route="DEL-BOM",snapshot=utc.date())["items"] == []
    assert search_quotes([row],route="DEL-BOM")["items"] == []


def test_condition_change_and_implausible_movement_are_review_flags():
    previous = obs()
    current = obs(observed_at=STAMP+timedelta(days=1), departure_date=previous.departure_date+timedelta(days=1),total_fare=Decimal("12000"))
    assert any("50%" in w for w in search_quotes([previous,current],route="DEL-BOM")["items"][0]["warnings"])
    changed = current.model_copy(update={"baggage_included":"15 kg"})
    result = search_quotes([previous,changed],route="DEL-BOM")
    assert any("conditions changed" in w for w in result["items"][0]["warnings"])
    assert result["items"][0]["status"] == "LIVE"
    assert len(build_dashboard([previous,changed],route="DEL-BOM")["trend"]) == 1


def test_non_economy_is_not_pooled_into_baseline():
    assert search_quotes([obs(cabin="BUSINESS")],route="DEL-BOM")["items"] == []
    assert build_dashboard([obs(cabin="BUSINESS")],route="DEL-BOM")["summary"]["index"] is None


@pytest.mark.parametrize("field,value", [("ticket_type","RETURN"),("passengers",2),("stops",1)])
def test_unsupported_products_fail_explicitly(field,value):
    with pytest.raises(ValueError):obs(**{field:value})


def test_config_exposes_no_secrets(monkeypatch):
    monkeypatch.setenv("AERONPAY_CLIENT_ID","secret-id")
    monkeypatch.setenv("AERONPAY_CLIENT_SECRET","secret-value")
    config = search_config([obs()])
    assert config["live_collection"]["configured"]
    assert "secret" not in str(config)
    assert 21 in config["horizons"] and 60 not in config["horizons"]


def test_search_api_uses_isolated_store_and_validates_inputs(tmp_path,monkeypatch):
    monkeypatch.setenv("AIRFARE_DB_PATH",str(tmp_path/"api.sqlite3"))
    store = ObservationStore(tmp_path/"api.sqlite3");store.insert_many([obs()])
    client = TestClient(app)
    assert client.get("/api/search/quotes",params={"route":"DEL-BOM"}).json()["items"]
    for params in ({"route":"DEL-DEL"},{"route":"ZZZ-BOM"},{"route":"DEL-BOM","horizon":60},{"route":"DEL-BOM","snapshot":"2099-01-01"}):
        assert client.get("/api/search/quotes",params=params).status_code == 422
    assert store.count() == 1


@pytest.mark.parametrize("changes",[{"routes":["DEL-BOM","DEL-BOM"]},{"horizon":60},{"routes":["DEL-DEL"]},{"stops":1},{"unexpected":1}])
def test_collection_plan_rejects_unsupported_or_duplicate_cells(changes):
    values=dict(routes=["DEL-BOM"],horizon=21);values.update(changes)
    with pytest.raises(ValueError):CollectionPlan(**values)


class FakeScraper:
    source_id="aeronpay"
    parser_version="test-1"
    def __init__(self,mode="live"):self.calls=[];self.mode=mode
    async def collect(self,request):
        self.calls.append(request)
        if self.mode=="raise":raise RuntimeError("private provider response")
        if self.mode=="empty":return []
        row=obs(source_id=self.source_id,observed_at=request.observed_at,origin=request.origin,destination=request.destination,
                departure_date=request.departure_date,horizon_days=(request.departure_date-request.observed_at.date()).days)
        if self.mode=="mismatch":row=row.model_copy(update={"destination":"BLR"})
        return [row]


def test_authorized_plan_collects_once_and_skips_restored_attempts(tmp_path,monkeypatch):
    sleeps=[]
    async def sleep(delay):sleeps.append(delay)
    monkeypatch.setattr("app.search.asyncio.sleep",sleep)
    store=ObservationStore(tmp_path/"plan.sqlite3");scraper=FakeScraper()
    plan=CollectionPlan(routes=["DEL-BOM","BOM-DEL"],horizon=21)
    assert asyncio.run(collect_plan(plan,scraper,store))==2
    assert sleeps==[4]
    assert all(r.horizon_days==21 for r in store.list_observations())
    assert asyncio.run(collect_plan(plan,scraper,store))==0
    assert len(scraper.calls)==2


@pytest.mark.parametrize("mode,status",[("raise","SOURCE_UNAVAILABLE"),("empty","PARSER_ERROR"),("mismatch","PARSER_ERROR")])
def test_plan_preserves_failures_without_prices(tmp_path,mode,status):
    store=ObservationStore(tmp_path/"plan.sqlite3")
    asyncio.run(collect_plan(CollectionPlan(routes=["DEL-BOM"],horizon=21),FakeScraper(mode),store))
    row=store.list_observations()[0]
    assert row.status.value==status and row.total_fare is None


def test_experimental_web_collector_not_invoked_by_search_plan(tmp_path):
    scraper=FakeScraper();scraper.source_id="google-flights"
    with pytest.raises(ValueError):asyncio.run(collect_plan(CollectionPlan(routes=["DEL-BOM"],horizon=21),scraper,ObservationStore(tmp_path/"test.sqlite3")))
    assert not scraper.calls
