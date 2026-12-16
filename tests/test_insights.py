"""Insights on synthetic fares with known patterns. No live store is used."""
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest

from app import insights
from app.config import ROUTES
from app.insights import build_insights, festivals
from app.models import FlightObservation, ObservationStatus as Status

IST = ZoneInfo("Asia/Kolkata")
ROUTE = ROUTES[0]
CODE = f"{ROUTE['origin']}-{ROUTE['destination']}"


def fare(departure, horizon, price, *, airline="6E", number="1", status=Status.LIVE, source="google-flights", raw=None, demo=False):
    seen = departure - timedelta(days=horizon)
    return FlightObservation(source_id=source, parser_version="t", observed_at=datetime.combine(seen, time(9), IST),
        origin=ROUTE["origin"], destination=ROUTE["destination"], departure_date=departure, horizon_days=horizon,
        airline=airline if status == Status.LIVE else "UNAVAILABLE", flight_number=f"{airline}-{number}" if status == Status.LIVE else None,
        total_fare=Decimal(price) if status == Status.LIVE else None, status=status, raw_payload=raw, is_demo=demo)


@pytest.fixture
def calendar(monkeypatch):
    items = [{"id": "fest", "name": "Fest", "date": date(2026, 11, 8), "start": date(2026, 11, 6), "end": date(2026, 11, 9), "source": "https://example.org"}]
    monkeypatch.setattr(insights, "festivals", lambda: items)
    return items


def season(price_for):
    days = [date(2026, 10, 1) + timedelta(days=i) for i in range(70)]
    return [fare(d, 7, price_for(d)) for d in days]


def test_festival_premium_against_nearby_ordinary_dates(calendar):
    records = season(lambda d: 10000 if date(2026, 11, 6) <= d <= date(2026, 11, 9) else 5000)
    result = build_insights(records)
    premium = next(p for p in result["premiums"] if p["route"] == CODE and p["horizon"] == 7)
    assert premium["premium"] == 100.0 and premium["window_days"] == 4 and premium["baseline_median"] == 5000
    wave = {w["offset"]: w["vs_baseline"] for w in result["waves"] if w["route"] == CODE}
    assert wave[0] == 100.0 and wave[-10] == 0.0


def test_premium_needs_half_the_window_observed(calendar):
    records = [r for r in season(lambda d: 5000) if r.departure_date not in (date(2026, 11, 6), date(2026, 11, 7), date(2026, 11, 8))]
    assert not build_insights(records)["premiums"]


def test_missing_and_demo_fares_are_never_counted(calendar):
    records = season(lambda d: 5000) + [fare(date(2026, 11, 7), 7, 0, status=Status.MISSING), fare(date(2026, 11, 7), 7, 99999, number="2", demo=True)]
    result = build_insights(records)
    assert all(c["median"] == 5000 for c in result["runway"])
    assert result["coverage"]["fares"] == 70


def test_one_lowest_fare_per_flight_and_day(calendar):
    d = date(2026, 10, 20)
    records = season(lambda _: 5000) + [fare(d, 7, 4000, source="serpapi-google-flights")]
    cell = next(c for c in build_insights(records)["runway"] if c["departure"] == d.isoformat())
    assert cell["flights"] == 1 and cell["median"] == 4000


def test_booking_curve_uses_only_departures_seen_at_every_window(calendar):
    shared = [date(2026, 12, 1) + timedelta(days=i) for i in range(5)]
    records = [fare(d, h, 4000 + 1000 * (h == 1)) for d in shared for h in (1, 7, 15, 30, 45)]
    records += [fare(date(2026, 10, 5), 1, 90000)]  # seen at one window only: excluded
    curve = {c["horizon"]: c["median"] for c in build_insights(records)["curve"] if c["route"] == CODE}
    assert curve == {1: 5000, 7: 4000, 15: 4000, 30: 4000, 45: 4000}


def test_airline_position_and_cheapest_share(calendar):
    records = []
    for i in range(40):
        d = date(2026, 10, 1) + timedelta(days=i)
        records += [fare(d, 7, 4000, airline="6E"), fare(d, 7, 5000, airline="AI"), fare(d, 7, 6000, airline="QP")]
    rows = {a["airline"]: a for a in build_insights(records)["airlines"]}
    assert rows["6E"]["vs_route"] == -20.0 and rows["6E"]["cheapest_share"] == 100.0 and rows["QP"]["cheapest_share"] == 0.0


def test_fare_clock_reads_departure_hours_only_when_reported(calendar):
    d = date(2026, 10, 20)
    leg = lambda h: '{"flight": {"departure_airport": {"id": "DEL", "time": "2026-10-20 %02d:00"}}}' % h
    records = [fare(d, 7, 4000, number="1", raw=leg(6)), fare(d, 7, 6000, number="2", raw=leg(18)), fare(d, 7, 5000, number="3")]
    clock = {c["hour"]: c for c in build_insights(records)["clock"]}
    assert clock[6]["vs_typical"] == -20.0 and clock[18]["vs_typical"] == 20.0 and clock[12]["flights"] == 0


def test_empty_store():
    assert build_insights([])["empty"] is True


def test_festival_calendar_is_well_formed():
    items = festivals()
    assert {f["id"] for f in items} >= {"diwali", "dussehra"}
    assert all(f["start"] <= f["date"] <= f["end"] and f["source"].startswith("https://") for f in items)
