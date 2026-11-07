"""Create a bounded national collection plan without making fare requests."""
from __future__ import annotations

import argparse
import json
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from app.config import HORIZONS, ROUTES, db_path
from app.domestic import airport_map, directory, known_route
from app.models import ObservationStatus
from app.store import ObservationStore

SOURCE_ID = "google-flights"
DAILY_BUDGET = 50
RUN_BUDGET = 25


def daily_attempts(records, day):
    return {(f"{r.origin}-{r.destination}", r.horizon_days, r.observed_at)
            for r in records if r.source_id == SOURCE_ID and not r.is_demo and r.observed_at.date() == day}


def plan_collection(records, day: date, *, strategy="reverse-first", routes=None, horizons=HORIZONS, max_searches=RUN_BUDGET,
                    supported_airports=None):
    if strategy not in {"reverse-first", "balanced"} or not 1 <= max_searches <= RUN_BUDGET:
        raise ValueError("invalid strategy or run budget (1-25)")
    if not horizons or any(h not in HORIZONS for h in horizons) or len(set(horizons)) != len(horizons):
        raise ValueError("unsupported or duplicate booking horizons")
    if routes is not None and (not routes or len(set(routes)) != len(routes) or any(not known_route(code) for code in routes)):
        raise ValueError("focus routes must be unique domestic candidate pairs")
    used = len(daily_attempts(records, day))
    remaining = max(0, min(max_searches, DAILY_BUDGET-used))
    attempted = {(code, horizon) for code, horizon, _ in daily_attempts(records, day)}
    source_errors = any(r.source_id == SOURCE_ID and not r.is_demo and r.observed_at.date() == day
                        and r.status in {ObservationStatus.ACCESS_RESTRICTED, ObservationStatus.SOURCE_UNAVAILABLE, ObservationStatus.PARSER_ERROR}
                        for r in records)
    if source_errors:
        remaining = 0
    directory_codes = set(airport_map())
    supported = directory_codes if supported_airports is None else directory_codes.intersection(supported_airports)
    unsupported = sorted(directory_codes-supported)
    if routes is not None and any(not set(code.split("-")).issubset(supported) for code in routes):
        raise ValueError("focus route includes an airport unsupported by the current source adapter")
    codes = sorted(supported)
    # Rotate origins daily, then vary the destination offset. This does not
    # imply service or weight the research index by the discovered sample.
    rotation = day.toordinal() % len(codes) if codes else 0
    origins = codes[rotation:] + codes[:rotation]
    balanced = [f"{a}-{codes[(codes.index(a)+shift)%len(codes)]}"
                for shift in range(1, len(codes)) for a in origins]
    if routes is not None:
        candidates = list(routes)
    else:
        reverse = [f"{r['destination']}-{r['origin']}" for r in ROUTES] if strategy == "reverse-first" else []
        candidates = list(dict.fromkeys(reverse+balanced))
    history = {}
    for record in records:
        if record.source_id == SOURCE_ID and not record.is_demo:
            cell = (f"{record.origin}-{record.destination}", record.horizon_days)
            history[cell] = max(history.get(cell, record.observed_at.isoformat()), record.observed_at.isoformat())
    if strategy == "balanced" and routes is None:
        turn = day.toordinal() % len(horizons)
        windows = list(horizons[turn:]) + list(horizons[:turn])
        cells = [(code, h) for h in windows for code in candidates]
        cells.sort(key=lambda cell: (cell in history, history.get(cell, "")))
    else:
        cells = [(code, h) for code in candidates for h in horizons]
    items = []
    if remaining:
        for code, horizon in cells:
            if not set(code.split("-")).issubset(supported) or not known_route(code) or (code, horizon) in attempted:
                continue
            a, b = code.split("-")
            items.append({"route": code, "origin": a, "destination": b, "horizon_days": horizon,
                          "departure_date": (day+timedelta(days=horizon)).isoformat()})
            if len(items) >= remaining:
                break
    return {"schema_version": 1, "source_id": SOURCE_ID, "planned_date": day.isoformat(), "strategy": strategy,
            "directory_sha256": directory()["source_sha256"], "daily_budget": DAILY_BUDGET,
            "daily_attempts_already_recorded": used, "request_count": len(items),
            "suppressed_due_to_source_errors": source_errors,
            "unsupported_airports": unsupported,
            "minimum_pacing_seconds": max(0, len(items)-1)*4, "items": items}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--strategy", choices=("reverse-first", "balanced"), default="reverse-first")
    parser.add_argument("--routes", help="Comma-separated focused routes, e.g. BLR-DEL,BOM-DEL")
    parser.add_argument("--horizon", type=int, choices=HORIZONS, action="append")
    parser.add_argument("--max-searches", type=int, default=RUN_BUDGET)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("output already exists; choose a new plan path")
    from app.scrapers.otas.google_flights import GoogleFlightsScraper
    result = plan_collection(ObservationStore(db_path()).list_observations(), datetime.now(ZoneInfo("Asia/Kolkata")).date(),
        strategy=args.strategy, routes=args.routes.split(",") if args.routes else None,
        horizons=args.horizon or HORIZONS, max_searches=args.max_searches,
        supported_airports=GoogleFlightsScraper.supported_airports())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2)+"\n", encoding="utf-8")
    print(f"Planned {result['request_count']} searches; {result['daily_attempts_already_recorded']}/{DAILY_BUDGET} already recorded today. No fares requested.")
