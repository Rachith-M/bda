"""Collect one daily batch from a configured source."""

from __future__ import annotations

import asyncio
import argparse
import os
import math
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app.config import HORIZONS, ROUTES, db_path
from app.models import FlightObservation, ObservationStatus
from app.scrapers.base import AirfareScraper, SearchRequest
from app.scrapers.demo import MockAirfareScraper
from app.scrapers.otas.aeronpay import AeronPayScraper
from app.scrapers.otas.google_flights import GoogleFlightsScraper
from app.store import ObservationStore
from app.domestic_plan import DAILY_BUDGET, SOURCE_ID, daily_attempts


# A refused session answers every search with nothing, which the library cannot
# tell apart from an absent fare. A run this long with no fare at all is an outage.
# Never stop early: the 22 November run recovered after 33 empty answers.
BLANK_RUN_MINIMUM = 10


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
            if scraper.source_id == SOURCE_ID and len(daily_attempts(store.list_observations(), observed_at.date())) >= DAILY_BUDGET:
                print("Shared daily source budget exhausted; stopping.", flush=True)
                return inserted
            request = SearchRequest(
                origin=route["origin"], destination=route["destination"],
                departure_date=observed_at.date() + timedelta(days=horizon), observed_at=observed_at,
            )
            inserted += store.insert_many(await scraper.collect(request))
    return inserted


async def collect_full_grid(
    scraper: AirfareScraper, *, interval_seconds: float = 4.0,
    retry_missing: bool = False, retry_delay_seconds: float = 60.0,
    observation_date: date | None = None,
) -> int:
    """Collect every configured route and horizon, skipping cells quoted today."""
    if not math.isfinite(interval_seconds) or interval_seconds < 0:
        raise ValueError("collection interval must be finite and nonnegative")
    if not math.isfinite(retry_delay_seconds) or retry_delay_seconds < interval_seconds:
        raise ValueError("retry delay must be finite and at least the collection interval")
    store = ObservationStore(db_path())
    inserted = 0
    attempted = 0
    consecutive_errors = 0
    collection_day = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    if observation_date is not None and observation_date != collection_day:
        raise ValueError("the requested observation date is not today's Indian date; no historical or future collection")
    missing_cells: set[tuple[str, int]] = set()
    error_states = {ObservationStatus.SOURCE_UNAVAILABLE, ObservationStatus.ACCESS_RESTRICTED, ObservationStatus.PARSER_ERROR}
    saw_error = False
    cells = [(route, horizon) for route in ROUTES for horizon in HORIZONS]
    held: list[FlightObservation] = []  # Empty outcomes, until a fare shows the source answers.
    seen_live = False
    try:
        for pass_number in range(2 if retry_missing else 1):
            if pass_number:
                if not missing_cells or saw_error:
                    break
                print(f"Waiting {retry_delay_seconds:g}s before one retry of {len(missing_cells)} missing cells.", flush=True)
                await asyncio.sleep(retry_delay_seconds)
            for route, horizon in cells:
                route_code = f"{route['origin']}-{route['destination']}"
                if pass_number and (route_code, horizon) not in missing_cells:
                    continue
                observed_at = datetime.now(ZoneInfo("Asia/Kolkata"))
                if observed_at.date() != collection_day:
                    print("Stopping at the observation-date boundary; no next-day retries.", flush=True)
                    return inserted
                existing = [item for item in store.list_observations(horizon=horizon, route=route_code)
                    if item.source_id == scraper.source_id
                    and item.observed_at.date() == observed_at.date()
                ]
                if any(item.status == ObservationStatus.LIVE for item in existing):
                    seen_live = True
                    print(f"{route_code} T+{horizon}: already collected today", flush=True)
                    continue
                if retry_missing and existing:
                    attempts = {item.observed_at for item in existing}
                    if len(attempts) >= 2 or any(item.status != ObservationStatus.MISSING for item in existing):
                        saw_error = saw_error or any(item.status in error_states for item in existing)
                        print(f"{route_code} T+{horizon}: retry budget exhausted or non-MISSING outcome; skipped", flush=True)
                        continue
                    # A quick same-day rerun must respect the cooldown too.
                    since_previous = (observed_at - max(attempts)).total_seconds()
                    if since_previous < retry_delay_seconds:
                        await asyncio.sleep(retry_delay_seconds - since_previous)
                if attempted:
                    await asyncio.sleep(interval_seconds)
                if scraper.source_id == SOURCE_ID and len(daily_attempts(store.list_observations() + held, collection_day)) >= DAILY_BUDGET:
                    print("Shared daily source budget exhausted; stopping.", flush=True)
                    return inserted
                # Timestamp the actual attempt after pacing, including a midnight check.
                observed_at = datetime.now(ZoneInfo("Asia/Kolkata"))
                if observed_at.date() != collection_day:
                    print("Stopping at the observation-date boundary; no next-day retries.", flush=True)
                    return inserted
                request = SearchRequest(
                    origin=route["origin"], destination=route["destination"],
                    departure_date=observed_at.date() + timedelta(days=horizon),
                    observed_at=observed_at,
                )
                observations = await scraper.collect(request)
                if not observations:
                    observations = [FlightObservation(
                        source_id=scraper.source_id, parser_version=scraper.parser_version,
                        observed_at=observed_at, origin=request.origin, destination=request.destination,
                        departure_date=request.departure_date, horizon_days=horizon,
                        airline="UNAVAILABLE", status=ObservationStatus.PARSER_ERROR,
                    )]
                attempted += 1
                if not seen_live and all(item.status == ObservationStatus.MISSING for item in observations):
                    held.extend(observations)
                else:
                    seen_live = seen_live or any(item.status == ObservationStatus.LIVE for item in observations)
                    inserted += store.insert_many(held + observations)
                    held.clear()
                live_count = sum(item.status == ObservationStatus.LIVE for item in observations)
                status = "LIVE" if live_count else observations[0].status.value
                print(f"{route_code} T+{horizon}: {live_count} quotes ({status})", flush=True)
                if any(item.status in error_states for item in observations):
                    saw_error = True
                    consecutive_errors += 1
                    if consecutive_errors >= 2:
                        print("Stopping after two consecutive source or parser failures.", flush=True)
                        return inserted
                else:
                    consecutive_errors = 0
                if not pass_number and not existing and all(item.status == ObservationStatus.MISSING for item in observations):
                    missing_cells.add((route_code, horizon))
        if attempted >= BLANK_RUN_MINIMUM and len(held) == attempted:
            print(f"All {attempted} searches returned nothing. Recorded as a source failure, not missing fares.", flush=True)
            held = [item.model_copy(update={"status": ObservationStatus.SOURCE_UNAVAILABLE}) for item in held]
    finally:
        # An interruption must not lose attempts that were already made.
        remaining = store.insert_many(held)
    return inserted + remaining


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", choices=("demo", "aeronpay", "google-flights"), default="demo")
    parser.add_argument("--route", choices=[f"{r['origin']}-{r['destination']}" for r in ROUTES])
    parser.add_argument("--horizon", type=int, choices=HORIZONS)
    parser.add_argument("--all", action="store_true", help="Collect the full configured grid; Google Flights only")
    parser.add_argument("--retry-missing", action="store_true", help="With --all, retry only MISSING cells once after 60s; at most two attempts per cell/day")
    parser.add_argument("--observation-date", type=date.fromisoformat, help="With --all, require this Indian observation date before any request")
    args = parser.parse_args()
    if args.observation_date and not args.all:
        parser.error("--observation-date requires --all")
    if args.retry_missing and not args.all:
        parser.error("--retry-missing requires --all")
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
        count = asyncio.run(collect_full_grid(scraper, retry_missing=args.retry_missing, observation_date=args.observation_date))
    else:
        count = asyncio.run(collect_batch(
            scraper, datetime.now(ZoneInfo("Asia/Kolkata")),
            selected_route=args.route, selected_horizon=args.horizon,
        ))
    print(f"Stored {count} observations. Source: {scraper.source_id}.")
