"""Collect one daily batch from a configured source."""

from __future__ import annotations

import asyncio
import argparse
import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from app.config import HORIZONS, ROUTES, db_path
from app.models import ObservationStatus
from app.scrapers.base import AirfareScraper, SearchRequest
from app.scrapers.demo import MockAirfareScraper
from app.scrapers.otas.aeronpay import AeronPayScraper
from app.scrapers.otas.google_flights import GoogleFlightsScraper
from app.store import ObservationStore


async def collect_batch(
    scraper: AirfareScraper, observed_at: datetime,
    *, selected_route: str | None = None, selected_horizon: int | None = None,
) -> int:
    store = ObservationStore(db_path())
    inserted = 0
    for route in ROUTES:
        if selected_route and f"{route['origin']}-{route['destination']}" != selected_route:
            continue
        for horizon in HORIZONS:
            if selected_horizon and horizon != selected_horizon:
                continue
            request = SearchRequest(
                origin=route["origin"], destination=route["destination"],
                departure_date=observed_at.date() + timedelta(days=horizon), observed_at=observed_at,
            )
            inserted += store.insert_many(await scraper.collect(request))
    return inserted


async def collect_full_grid(scraper: AirfareScraper, *, interval_seconds: float = 4.0) -> int:
    """Collect every configured route and horizon, skipping cells quoted today."""
    store = ObservationStore(db_path())
    inserted = 0
    attempted = 0
    consecutive_errors = 0
    for route in ROUTES:
        route_code = f"{route['origin']}-{route['destination']}"
        for horizon in HORIZONS:
            observed_at = datetime.now(ZoneInfo("Asia/Kolkata"))
            existing = store.list_observations(horizon=horizon, route=route_code)
            if any(
                item.source_id == scraper.source_id
                and item.observed_at.date() == observed_at.date()
                and item.status == ObservationStatus.LIVE
                for item in existing
            ):
                print(f"{route_code} T+{horizon}: already collected today", flush=True)
                continue
            if attempted:
                await asyncio.sleep(interval_seconds)
            request = SearchRequest(
                origin=route["origin"], destination=route["destination"],
                departure_date=observed_at.date() + timedelta(days=horizon),
                observed_at=observed_at,
            )
            observations = await scraper.collect(request)
            inserted += store.insert_many(observations)
            attempted += 1
            live_count = sum(item.status == ObservationStatus.LIVE for item in observations)
            status = "LIVE" if live_count else observations[0].status.value
            print(f"{route_code} T+{horizon}: {live_count} quotes ({status})", flush=True)
            if status in ("SOURCE_UNAVAILABLE", "ACCESS_RESTRICTED", "PARSER_ERROR"):
                consecutive_errors += 1
                if consecutive_errors >= 2:
                    print("Stopping after two consecutive source or parser failures.", flush=True)
                    return inserted
            else:
                consecutive_errors = 0
    return inserted


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", choices=("demo", "aeronpay", "google-flights"), default="demo")
    parser.add_argument("--route", choices=[f"{r['origin']}-{r['destination']}" for r in ROUTES])
    parser.add_argument("--horizon", type=int, choices=HORIZONS)
    parser.add_argument("--all", action="store_true", help="Collect the full configured grid; Google Flights only")
    args = parser.parse_args()
    if args.all and (args.source != "google-flights" or args.route or args.horizon):
        parser.error("--all requires --source google-flights and no --route or --horizon")
    if args.source in ("aeronpay", "google-flights"):
        if not args.all and (not args.route or not args.horizon):
            parser.error("a live-source run requires an explicit --route and --horizon")
    if args.source == "aeronpay":
        client_id = os.getenv("AERONPAY_CLIENT_ID", "")
        client_secret = os.getenv("AERONPAY_CLIENT_SECRET", "")
        if not client_id or not client_secret:
            parser.error("AERONPAY_CLIENT_ID and AERONPAY_CLIENT_SECRET must be set")
        scraper: AirfareScraper = AeronPayScraper(client_id, client_secret)
    elif args.source == "google-flights":
        scraper = GoogleFlightsScraper()
    else:
        scraper = MockAirfareScraper()
    if args.all:
        count = asyncio.run(collect_full_grid(scraper))
    else:
        count = asyncio.run(collect_batch(
            scraper, datetime.now(ZoneInfo("Asia/Kolkata")),
            selected_route=args.route, selected_horizon=args.horizon,
        ))
    print(f"Stored {count} observations. Source: {scraper.source_id}.")
