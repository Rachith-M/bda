"""Execute one reviewed domestic search plan within the shared source budget."""
from __future__ import annotations

import argparse
import asyncio
import json
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from app.archive import archive_path, export_day, load_archive
from app.config import HORIZONS, db_path
from app.domestic import directory, known_route
from app.domestic_plan import DAILY_BUDGET, RUN_BUDGET, SOURCE_ID, daily_attempts
from app.models import FlightObservation, ObservationStatus
from app.scrapers.base import AirfareScraper, SearchRequest
from app.scrapers.otas.google_flights import GoogleFlightsScraper
from app.store import ObservationStore


def validate_plan(plan: dict, day: date):
    if not isinstance(plan, dict):
        raise ValueError("plan must be an object")
    if (plan.get("schema_version") != 1 or plan.get("source_id") != SOURCE_ID
        or plan.get("planned_date") != day.isoformat() or plan.get("directory_sha256") != directory()["source_sha256"]):
        raise ValueError("plan date, source or airport-directory version does not match")
    items = plan.get("items")
    if not isinstance(items, list) or len(items) > RUN_BUDGET or plan.get("request_count") != len(items):
        raise ValueError("invalid plan request count (maximum 25)")
    cells = set()
    for item in items:
        if not isinstance(item, dict) or not {"route", "horizon_days", "origin", "destination", "departure_date"}.issubset(item):
            raise ValueError("plan cell is incomplete")
        code, horizon = item["route"], item["horizon_days"]
        if (not isinstance(code, str) or not isinstance(horizon, int) or isinstance(horizon, bool)
            or not known_route(code) or horizon not in HORIZONS or code != f"{item['origin']}-{item['destination']}"
            or item["departure_date"] != (day+timedelta(days=horizon)).isoformat() or (code, horizon) in cells):
            raise ValueError("invalid or duplicate route/horizon in plan")
        cells.add((code, horizon))
    return items


async def execute_plan(plan: dict, scraper: AirfareScraper, store: ObservationStore) -> int:
    day = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    items = validate_plan(plan, day)
    if scraper.source_id != SOURCE_ID:
        raise ValueError("plan source does not match adapter")
    inserted, attempted, errors = 0, 0, 0
    error_states = {ObservationStatus.SOURCE_UNAVAILABLE, ObservationStatus.ACCESS_RESTRICTED, ObservationStatus.PARSER_ERROR}
    for item in items:
        existing = daily_attempts(store.list_observations(), day)
        if len(existing) >= DAILY_BUDGET:
            print("Shared daily source budget exhausted; stopping.", flush=True)
            break
        if any(code == item["route"] and horizon == item["horizon_days"] for code, horizon, _ in existing):
            continue
        if attempted:
            await asyncio.sleep(4)
        observed = datetime.now(ZoneInfo("Asia/Kolkata"))
        if observed.date() != day:
            print("Observation date changed; stopping without next-day requests.", flush=True)
            break
        request = SearchRequest(origin=item["origin"], destination=item["destination"],
                                departure_date=date.fromisoformat(item["departure_date"]), observed_at=observed)
        observations = await scraper.collect(request)
        if not observations:
            observations = [FlightObservation(source_id=SOURCE_ID, parser_version=scraper.parser_version, observed_at=observed,
                origin=request.origin, destination=request.destination, departure_date=request.departure_date,
                horizon_days=item["horizon_days"], airline="UNAVAILABLE", status=ObservationStatus.PARSER_ERROR)]
        inserted += store.insert_many(observations)
        attempted += 1
        live = sum(r.status == ObservationStatus.LIVE for r in observations)
        print(f"{item['route']} T+{item['horizon_days']}: {live} quotes; " + ", ".join(sorted({r.status.value for r in observations})), flush=True)
        errors = errors+1 if any(r.status in error_states for r in observations) else 0
        if errors >= 2:
            print("Stopping after two consecutive source/parser failures.", flush=True)
            break
    return inserted


def plan_complete(plan: dict, records: list[FlightObservation]) -> bool:
    """Discovery is complete when each cell was attempted without a source error.

    An empty result is an honest discovery outcome, not evidence of a service
    or a failure to execute the plan. The fixed pilot's live-coverage check is
    independent and remains strict.
    """
    day = date.fromisoformat(plan["planned_date"])
    expected = {(i["route"], i["horizon_days"]) for i in plan["items"]}
    relevant = [r for r in records if r.source_id == SOURCE_ID and not r.is_demo and r.observed_at.date() == day
                and (f"{r.origin}-{r.destination}", r.horizon_days) in expected]
    completed = {(f"{r.origin}-{r.destination}", r.horizon_days) for r in relevant
                 if r.status in {ObservationStatus.LIVE, ObservationStatus.MISSING, ObservationStatus.SOLD_OUT}}
    return completed == expected and not any(r.status not in {
        ObservationStatus.LIVE, ObservationStatus.MISSING, ObservationStatus.SOLD_OUT
    } for r in relevant)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path)
    parser.add_argument("--archive-directory", type=Path, default=Path("data/live-archive"))
    args = parser.parse_args()
    plan = json.loads(args.plan.read_text(encoding="utf-8"))
    day = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    validate_plan(plan, day)  # Validate before opening or changing any store.
    store = ObservationStore(db_path())
    previous = archive_path(args.archive_directory, day)
    if previous.exists():
        store.insert_many(load_archive(previous))
    try:
        count = asyncio.run(execute_plan(plan, GoogleFlightsScraper(), store))
        print(f"Stored {count} new canonical observations.")
    finally:
        if daily_attempts(store.list_observations(), day):
            print(f"Preserved {export_day(store, args.archive_directory, day)}")
    if not plan_complete(plan, store.list_observations()):
        raise SystemExit("Discovery plan has unattempted cells or source/validation errors. Recorded attempts were preserved.")
