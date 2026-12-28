"""Refresh live fares for the configured routes through SerpApi, on demand.

  python -m app.refresh                     5 searches: every route, 7 days ahead
  python -m app.refresh --horizon 1 7       10 searches
  python -m app.refresh --full              25 searches: every booking window
  python -m app.refresh --scheduled         the hosted plan, sized for 250 searches a month:
                                            7 days ahead daily, other windows four times a month
"""

from __future__ import annotations

import argparse
import asyncio
import os
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from app.config import HORIZONS, ROOT, ROUTES
from app.models import ObservationStatus
from app.scrapers.base import SearchRequest
from app.scrapers.otas.serpapi_flights import SerpApiFlightsScraper, api_key
from app.store import ObservationStore

IST = ZoneInfo("Asia/Kolkata")
DAILY_LIMIT = 50
DAILY_HORIZON = 7
# Each date falls once in any monthly billing period: 31 * 5 + 4 * 20 = 235 of 250 searches.
WIDE_DATES = (1, 8, 15, 22)
FAILURES = {ObservationStatus.SOURCE_UNAVAILABLE, ObservationStatus.ACCESS_RESTRICTED, ObservationStatus.PARSER_ERROR}


def searches_today(store: ObservationStore, source_id: str, day) -> int:
    return len({(r.origin, r.destination, r.horizon_days, r.observed_at)
                for r in store.list_observations(observed_date=day.isoformat()) if r.source_id == source_id})


def collected_today(store: ObservationStore, source_id: str, day, horizons) -> bool:
    """True when every requested cell already has a live fare on this date."""
    have = {(r.origin, r.destination, r.horizon_days) for r in store.list_observations(observed_date=day.isoformat())
            if r.source_id == source_id and r.status == ObservationStatus.LIVE}
    return all((r["origin"], r["destination"], h) in have for r in ROUTES for h in horizons)


def wide_period_start(day: date) -> date:
    """The latest wide date on or before this day."""
    while day.day not in WIDE_DATES:
        day -= timedelta(days=1)
    return day


def scheduled_cells(store: ObservationStore, source_id: str, day: date, left: int | None, renewal: date | None) -> list[tuple[dict, int]]:
    """Cells the monthly plan still owes today.

    The daily window comes first. The other windows are owed once from each wide
    date, so a day the hosted job skips is made up on the next run. They are
    dropped when they would use searches the daily window needs before renewal.
    """
    start = wide_period_start(day)
    seen = [r for r in store.list_observations() if r.source_id == source_id and start <= r.observed_at.astimezone(IST).date() <= day]
    today = {(r.origin, r.destination) for r in seen
             if r.horizon_days == DAILY_HORIZON and r.observed_at.astimezone(IST).date() == day and r.status == ObservationStatus.LIVE}
    answered = {(r.origin, r.destination, r.horizon_days) for r in seen if r.status not in FAILURES}
    daily = [(route, DAILY_HORIZON) for route in ROUTES if (route["origin"], route["destination"]) not in today]
    wide = [(route, h) for h in HORIZONS if h != DAILY_HORIZON for route in ROUTES
            if (route["origin"], route["destination"], h) not in answered]
    if not wide:
        return daily
    if left is None or renewal is None or renewal <= day:
        print("Other booking windows skipped: the plan's renewal date is not known.", flush=True)
        return daily
    reserve = len(ROUTES) * ((renewal - day).days - 1)
    if left - len(daily) - len(wide) < reserve:
        print(f"Other booking windows skipped: {left} searches left and {reserve} are kept for daily fares until {renewal}.", flush=True)
        return daily
    return daily + wide


async def refresh(scraper, store: ObservationStore, horizons=(7,), *, pause: float = 1.0, cells=None) -> tuple[int, int]:
    """Return (cells with live fares, cells planned). Stops at the first source failure."""
    day = datetime.now(IST).date()
    if cells is None:
        cells = [(route, horizon) for horizon in horizons for route in ROUTES]
    used, left = searches_today(store, scraper.source_id, day), scraper.searches_left()
    if left is None:
        raise RuntimeError("SerpApi did not confirm the account. Check the key in .env and your connection.")
    if len(cells) > left:
        raise RuntimeError(f"This needs {len(cells)} searches and the plan has {left} left.")
    if used + len(cells) > DAILY_LIMIT:
        raise RuntimeError(f"This needs {len(cells)} searches; {used} of today's {DAILY_LIMIT} are used.")
    live = 0
    for position, (route, horizon) in enumerate(cells):
        if position:
            await asyncio.sleep(pause)
        now = datetime.now(IST)
        if now.date() != day:
            print("Stopping at midnight so one refresh stays on one date.", flush=True)
            break
        found = await scraper.collect(SearchRequest(
            origin=route["origin"], destination=route["destination"],
            departure_date=day + timedelta(days=horizon), observed_at=now))
        store.insert_many(found)
        fares = [item.total_fare for item in found if item.status == ObservationStatus.LIVE]
        live += bool(fares)
        print(f"{route['origin']}-{route['destination']} T+{horizon}: "
              + (f"{len(fares)} fares from INR {min(fares):,.0f}" if fares else found[0].status.value), flush=True)
        if found[0].status in FAILURES:
            print("Stopping after a source failure.", flush=True)
            break
    return live, len(cells)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--horizon", type=int, nargs="+", choices=HORIZONS, default=[7])
    group.add_argument("--full", action="store_true", help="Every booking window")
    group.add_argument("--scheduled", action="store_true", help="Only what the monthly plan still owes today")
    parser.add_argument("--once-daily", action="store_true", help="Do nothing if today already has these fares")
    parser.add_argument("--db", type=Path, default=Path(os.getenv("AIRFARE_DB_PATH") or "data/live-observations.sqlite3"))
    args = parser.parse_args()
    key = api_key()
    if not key:
        parser.error("set SERPAPI_API_KEY in the local .env file")
    scraper = SerpApiFlightsScraper(key)
    horizons = HORIZONS if args.full else tuple(dict.fromkeys(args.horizon))
    store = ObservationStore(args.db if args.db.is_absolute() else ROOT / args.db)
    cells = None
    if args.scheduled:
        cells = scheduled_cells(store, scraper.source_id, datetime.now(IST).date(), *scraper.quota())
        if not cells:
            print("Nothing is due today.")
            return
    elif args.once_daily and collected_today(store, scraper.source_id, datetime.now(IST).date(), horizons):
        print("Today's live fares are already stored.")
        return
    try:
        live, planned = asyncio.run(refresh(scraper, store, horizons, cells=cells))
    except RuntimeError as error:
        raise SystemExit(str(error)) from None
    print(f"{live} of {planned} cells have live fares. Searches left on the plan: {scraper.searches_left()}.")
    if live < planned:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
