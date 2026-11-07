from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.index import build_dashboard
from app.models import FlightObservation, ObservationStatus


def observation(fare, **updates):
    stamp = datetime(2026, 10, 29, 9, tzinfo=ZoneInfo("Asia/Kolkata"))
    values = dict(source_id="test", parser_version="1", observed_at=stamp,
                  origin="DEL", destination="BOM", departure_date=stamp.date()+timedelta(days=7),
                  horizon_days=7, airline="AI", flight_number="AI-1", total_fare=None if fare is None else Decimal(str(fare)))
    values.update(updates)
    return FlightObservation(**values)


def test_lowest_quote_uses_latest_offer_and_preserves_median_index():
    early = observation(1000)
    later = observation(4000, observed_at=early.observed_at+timedelta(hours=1))
    other = observation(6000, flight_number="AI-2")
    result = build_dashboard([early, later, other], route="DEL-BOM")
    assert result["routes"][0]["lowest_fare"] == 4000
    assert result["routes"][0]["fare"] == 5000
    assert result["summary"]["index"] == 100


def test_lowest_quote_respects_airline_horizon_date_and_live_mode():
    live = observation(5000)
    demo = observation(100, source_id="demo", is_demo=True)
    other_airline = observation(2000, airline="6E", flight_number="6E-1")
    old = observation(10, observed_at=live.observed_at-timedelta(days=1),
                      departure_date=live.departure_date-timedelta(days=1))
    other_window = observation(50, horizon_days=15, departure_date=live.observed_at.date()+timedelta(days=15))
    result = build_dashboard([live, demo, other_airline, old, other_window], route="DEL-BOM", airline="AI")
    assert result["routes"][0]["lowest_fare"] == 5000


def test_unavailable_route_has_no_lowest_fare():
    missing = observation(None, total_fare=None, status=ObservationStatus.MISSING)
    result = build_dashboard([missing], route="DEL-BOM")
    assert result["routes"][0]["lowest_fare"] is None
