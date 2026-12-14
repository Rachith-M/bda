"""Synthetic responses in SerpApi's documented shape. No request is made."""
import asyncio
import copy
import json
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from app import refresh as refresh_module
from app.config import ROUTES
from app.index import build_dashboard
from app.models import FlightObservation, ObservationStatus as Status
from app.scrapers.base import SearchRequest
from app.scrapers.otas.serpapi_flights import SerpApiFlightsScraper, api_key
from app.store import ObservationStore

IST = ZoneInfo("Asia/Kolkata")
STAMP = datetime(2026, 12, 14, 13, tzinfo=IST)
REQUEST = SearchRequest(origin="DEL", destination="BOM", departure_date=STAMP.date() + timedelta(days=7), observed_at=STAMP)


def offer(number="6E 395", price=7024, **changes):
    leg = {"departure_airport": {"id": "DEL", "time": "2026-12-21 22:00"}, "arrival_airport": {"id": "BOM", "time": "2026-12-22 00:25"},
           "airline": "IndiGo", "flight_number": number, "travel_class": "Economy", "duration": 145, **changes}
    return {"flights": [leg], "price": price, "type": "One way", "booking_token": "opaque"}


def payload(*offers, **extra):
    return {"search_parameters": {"currency": "INR"}, "best_flights": list(offers[:1]), "other_flights": list(offers[1:]), **extra}


def parse(data):
    return SerpApiFlightsScraper("test-key").parse_response(REQUEST, data)


def test_offers_become_canonical_observations():
    records = parse(payload(offer(), offer("AI 2437", 7486), offer("6E 395", 6900)))
    assert [(r.airline, r.flight_number, r.total_fare) for r in records] == [("6E", "6E-395", Decimal(6900)), ("AI", "AI-2437", Decimal(7486))]
    assert all(r.status == Status.LIVE and r.horizon_days == 7 and not r.is_demo for r in records)
    assert "opaque" not in records[0].raw_payload and json.loads(records[0].raw_payload)["price"] == 6900


def test_unpriced_and_mismatched_offers_are_never_fares():
    connecting = offer(); connecting["flights"] = connecting["flights"] * 2
    wrong_day = offer(departure_airport={"id": "DEL", "time": "2026-12-22 01:00"})
    records = parse(payload(offer("SG 612", None), connecting, wrong_day, offer(travel_class="Business"),
                            offer(arrival_airport={"id": "NMI", "time": "2026-12-22 00:25"})))
    assert [(r.status, r.total_fare) for r in records] == [(Status.MISSING, None)]


@pytest.mark.parametrize("data,status", [
    ({"error": "Google Flights hasn't returned any results for this query."}, Status.MISSING),
    ({"error": "Your account has run out of searches."}, Status.SOURCE_UNAVAILABLE),
    ({}, Status.PARSER_ERROR), ([], Status.PARSER_ERROR),
    ({**payload(offer()), "search_parameters": {"currency": "USD"}}, Status.PARSER_ERROR),
    (payload(offer(price=0)), Status.PARSER_ERROR), (payload(offer("unknown")), Status.PARSER_ERROR),
])
def test_outages_are_distinct_from_missing_fares(data, status):
    assert [r.status for r in parse(copy.deepcopy(data))] == [status]


@pytest.mark.parametrize("code,status", [(401, Status.ACCESS_RESTRICTED), (429, Status.SOURCE_UNAVAILABLE), (0, Status.SOURCE_UNAVAILABLE)])
def test_http_failures_are_explicit(monkeypatch, code, status):
    scraper = SerpApiFlightsScraper("test-key")
    monkeypatch.setattr(scraper, "_get", lambda path, params: (code, {}))
    assert asyncio.run(scraper.collect(REQUEST))[0].status == status


def test_key_is_read_from_local_env_file_only_when_set(tmp_path, monkeypatch):
    for name in ("SERPAPI_API_KEY", "SERP_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    path = tmp_path / ".env"
    assert api_key(path) == ""
    path.write_text("OTHER=1\nSERP_API_KEY = 'abc' \n", encoding="utf-8")
    assert api_key(path) == "abc"
    with pytest.raises(ValueError):
        SerpApiFlightsScraper("")


class Scripted(SerpApiFlightsScraper):
    def __init__(self, statuses, left=250):
        super().__init__("test-key")
        self.statuses, self.left, self.requests = iter(statuses), left, []

    def searches_left(self):
        return self.left

    async def collect(self, request):
        self.requests.append(request)
        status = next(self.statuses)
        if status != Status.LIVE:
            return self._failure(request, status)
        return [FlightObservation(source_id=self.source_id, parser_version="t", observed_at=request.observed_at, origin=request.origin,
                destination=request.destination, departure_date=request.departure_date, horizon_days=(request.departure_date-request.observed_at.date()).days,
                airline="6E", flight_number="6E-1", total_fare=Decimal(5000))]


def run(scraper, store, horizons=(7,)):
    return asyncio.run(refresh_module.refresh(scraper, store, horizons, pause=0))


def test_refresh_covers_every_route_and_can_repeat(tmp_path):
    store = ObservationStore(tmp_path / "t.sqlite3")
    assert run(Scripted([Status.LIVE] * 5), store) == (len(ROUTES), len(ROUTES))
    assert run(Scripted([Status.LIVE] * 5), store) == (len(ROUTES), len(ROUTES))
    assert store.count() == 2 * len(ROUTES), "A later refresh adds observations and replaces none"


def test_once_daily_needs_every_route(tmp_path):
    store = ObservationStore(tmp_path / "t.sqlite3")
    day = datetime.now(IST).date()
    run(Scripted([Status.LIVE, Status.ACCESS_RESTRICTED]), store)
    assert not refresh_module.collected_today(store, "serpapi-google-flights", day, (7,))
    run(Scripted([Status.LIVE] * 5), store)
    assert refresh_module.collected_today(store, "serpapi-google-flights", day, (7,))
    assert not refresh_module.collected_today(store, "serpapi-google-flights", day, (1, 7))


def test_refresh_stops_at_the_first_source_failure(tmp_path):
    scraper = Scripted([Status.LIVE, Status.ACCESS_RESTRICTED])
    assert run(scraper, ObservationStore(tmp_path / "t.sqlite3")) == (1, len(ROUTES))
    assert len(scraper.requests) == 2


@pytest.mark.parametrize("left", [None, 4])
def test_refresh_checks_the_plan_before_searching(tmp_path, left):
    scraper = Scripted([], left)
    with pytest.raises(RuntimeError):
        run(scraper, ObservationStore(tmp_path / "t.sqlite3"))
    assert not scraper.requests


def test_refresh_respects_its_daily_limit(tmp_path, monkeypatch):
    monkeypatch.setattr(refresh_module, "DAILY_LIMIT", 7)
    store = ObservationStore(tmp_path / "t.sqlite3")
    run(Scripted([Status.LIVE] * 5), store)
    with pytest.raises(RuntimeError):
        run(Scripted([]), store)


def test_a_second_source_does_not_move_the_index():
    def fare(source, day, price):
        return FlightObservation(source_id=source, parser_version="t", observed_at=STAMP + timedelta(days=day), origin="DEL", destination="BOM",
            departure_date=(STAMP + timedelta(days=day + 7)).date(), horizon_days=7, airline="6E", flight_number="6E-1", fare_family="UNSPECIFIED", total_fare=Decimal(price))
    base = [fare("google-flights", 0, 5000), fare("google-flights", 1, 5500)]
    assert build_dashboard(base)["trend"] == build_dashboard(base + [fare("serpapi-google-flights", 1, 9000)])["trend"]
