"""Compare the two fare sources on days both observed. Read-only.

The rule for linking SerpApi fares into the index was fixed in ADR-046 before any
shared day existed. This report applies it and never changes the index.
"""

from __future__ import annotations

import argparse
import os
from collections import defaultdict
from pathlib import Path
from statistics import median

from app.config import ROOT, ROUTES
from app.models import FlightObservation, ObservationStatus
from app.store import ObservationStore

INDEX_SOURCE = "google-flights"
LIVE_SOURCE = "serpapi-google-flights"
MIN_DAYS = 10
MIN_FLIGHTS = 10          # matched flights for a route and day to count
MAX_MEDIAN_GAP = 0.01     # overall median price ratio within 1% of equal
MAX_CELL_GAP = 0.03       # a route-day agrees when its median ratio is within 3%
MIN_AGREEING = 0.90       # share of route-days that must agree


def compare(observations: list[FlightObservation], horizon: int = 7) -> dict:
    routes = {f"{r['origin']}-{r['destination']}" for r in ROUTES}
    latest: dict[tuple, FlightObservation] = {}
    for item in observations:
        route = f"{item.origin}-{item.destination}"
        if (item.is_demo or item.status != ObservationStatus.LIVE or item.horizon_days != horizon or not item.flight_number
                or item.source_id not in (INDEX_SOURCE, LIVE_SOURCE) or route not in routes):
            continue
        key = (item.observed_at.date(), route, item.flight_number, item.source_id)
        if key not in latest or item.observed_at > latest[key].observed_at:
            latest[key] = item
    cells: dict[tuple, list[float]] = defaultdict(list)
    for (day, route, flight, source), item in latest.items():
        other = latest.get((day, route, flight, LIVE_SOURCE))
        if source == INDEX_SOURCE and other:
            cells[(day, route)].append(float(other.total_fare / item.total_fare))
    usable = {key: median(ratios) for key, ratios in cells.items() if len(ratios) >= MIN_FLIGHTS}
    days = sorted({day for day, _ in usable})
    overall = median(usable.values()) if usable else None
    agreeing = sum(abs(r - 1) <= MAX_CELL_GAP for r in usable.values()) / len(usable) if usable else None
    covered = {route for _, route in usable} == routes
    passed = bool(usable) and abs(overall - 1) <= MAX_MEDIAN_GAP and agreeing >= MIN_AGREEING
    verdict = "WAIT" if len(days) < MIN_DAYS or not covered else "LINK" if passed else "KEEP_SEPARATE"
    return {"horizon": horizon, "days": [d.isoformat() for d in days], "median_ratio": overall, "agreeing": agreeing,
            "cells": {f"{d} {r}": {"ratio": usable[(d, r)], "flights": len(cells[(d, r)])} for d, r in sorted(usable)},
            "verdict": verdict}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--horizon", type=int, default=7)
    parser.add_argument("--db", type=Path, default=Path(os.getenv("AIRFARE_DB_PATH") or "data/live-observations.sqlite3"))
    args = parser.parse_args()
    path = args.db if args.db.is_absolute() else ROOT / args.db
    result = compare(ObservationStore(path).list_observations(horizon=args.horizon), args.horizon)
    print(f"Days seen by both sources: {len(result['days'])} of {MIN_DAYS} needed.")
    for name, cell in result["cells"].items():
        print(f"  {name}: SerpApi {100 * (cell['ratio'] - 1):+.1f}% over {cell['flights']} matched flights")
    if result["cells"]:
        print(f"Median difference {100 * (result['median_ratio'] - 1):+.1f}%; {result['agreeing']:.0%} of route-days agree within {MAX_CELL_GAP:.0%}.")
    print({"WAIT": "Verdict: keep collecting before deciding.", "LINK": "Verdict: the sources agree; linking is justified.",
           "KEEP_SEPARATE": "Verdict: the sources differ; keep them apart."}[result["verdict"]])


if __name__ == "__main__":
    main()
