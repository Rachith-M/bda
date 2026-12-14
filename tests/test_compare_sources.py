from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.compare_sources import INDEX_SOURCE, LIVE_SOURCE, compare
from app.config import ROUTES
from app.models import FlightObservation

START = datetime(2026, 12, 14, 9, tzinfo=ZoneInfo("Asia/Kolkata"))


def both(days, ratio, *, flights=10, routes=ROUTES):
    records = []
    for day in range(days):
        for route in routes:
            for number in range(flights):
                for source, price in ((INDEX_SOURCE, 5000 + number * 100), (LIVE_SOURCE, (5000 + number * 100) * ratio)):
                    stamp = START + timedelta(days=day)
                    records.append(FlightObservation(source_id=source, parser_version="t", observed_at=stamp, origin=route["origin"],
                        destination=route["destination"], departure_date=stamp.date() + timedelta(days=7), horizon_days=7, airline="6E",
                        flight_number=f"6E-{number}", fare_family="UNSPECIFIED", total_fare=Decimal(str(round(price, 2)))))
    return records


def test_verdict_waits_for_enough_shared_days_and_every_route():
    assert compare([])["verdict"] == "WAIT"
    assert compare(both(9, 1.0))["verdict"] == "WAIT"
    assert compare(both(10, 1.0, routes=ROUTES[:4]))["verdict"] == "WAIT"
    assert compare(both(10, 1.0, flights=9))["days"] == []


def test_verdict_links_only_close_prices():
    assert compare(both(10, 1.005))["verdict"] == "LINK"
    assert compare(both(10, 1.02))["verdict"] == "KEEP_SEPARATE"


def test_only_the_same_flight_on_the_same_day_is_compared():
    records = [r for r in both(2, 1.0) if (r.source_id == INDEX_SOURCE) == (r.observed_at.day == START.day)]
    assert compare(records)["cells"] == {}
