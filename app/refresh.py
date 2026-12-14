"""Refresh live fares for the configured routes through SerpApi, on demand.

  python -m app.refresh                     5 searches: every route, 7 days ahead
  python -m app.refresh --horizon 1 7       10 searches
  python -m app.refresh --full              25 searches: every booking window
"""

from __future__ import annotations

import argparse
import asyncio
import os
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from app.config import HORIZONS, ROOT, ROUTES
from app.models import ObservationStatus
from app.scrapers.base import SearchRequest
from app.scrapers.otas.serpapi_flights import SerpApiFlightsScraper, api_key
from app.store import ObservationStore

IST = ZoneInfo("Asia/Kolkata")
DAILY_LIMIT = 50
FAILURES = {ObservationStatus.SOURCE_UNAVAILABLE, ObservationStatus.ACCESS_RESTRICTED, ObservationStatus.PARSER_ERROR}


def searches_today(store: ObservationStore, source_id: str, day) -> int:
    return len({(r.origin, r.destination, r.horizon_days, r.observed_at)
                for r in store.list_observations(observed_date=day.isoformat()) if r.source_id == source_id})


def collected_today(store: ObservationStore, source_id: str, day, horizons) -> bool:
    """True when every requested cell already has a live fare on this date."""
    have = {(r.origin, r.destination, r.horizon_days) for r in store.list_observations(observed_date=day.isoformat())
            if r.source_id == source_id and r.status == ObservationStatus.LIVE}
    return all((r["origin"], r["destination"], h) in have for r in ROUTES for h in horizons)


async def refresh(scraper, store: ObservationStore, horizons=(7,), *, pause: float = 1.0) -> tuple[int, int]:
    """Return (cells with live fares, cells planned). Stops at the first source failure."""
    day = datetime.now(IST).date()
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
    parser.add_argument("--once-daily", action="store_true", help="Do nothing if today already has these fares")
    parser.add_argument("--db", type=Path, default=Path(os.getenv("AIRFARE_DB_PATH") or "data/live-observations.sqlite3"))
    args = parser.parse_args()
    key = api_key()
    if not key:
        parser.error("set SERPAPI_API_KEY in the local .env file")
    scraper = SerpApiFlightsScraper(key)
    horizons = HORIZONS if args.full else tuple(dict.fromkeys(args.horizon))
    store = ObservationStore(args.db if args.db.is_absolute() else ROOT / args.db)
    if args.once_daily and collected_today(store, scraper.source_id, datetime.now(IST).date(), horizons):
        print("Today's live fares are already stored.")
        return
    try:
        live, planned = asyncio.run(refresh(scraper, store, horizons))
    except RuntimeError as error:
        raise SystemExit(str(error)) from None
    print(f"{live} of {planned} cells have live fares. Searches left on the plan: {scraper.searches_left()}.")
    if live < planned:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
