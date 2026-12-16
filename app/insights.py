"""Exploratory fare analytics for the Insights page. Read-only and derived.

Every measure compares fares within one route, and usually within one booking
window, so routes with different price levels can be shown together. Nothing here
feeds the index.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import median

import yaml

from app.config import HORIZONS, ROOT, ROUTES
from app.models import FlightObservation, ObservationStatus

WAVE_DAYS = 14          # days either side of a festival shown in the wave
BASELINE_DAYS = 35      # departures this far from a window form its baseline
MIN_BASELINE = 7        # baseline departure days needed to report a premium
WEEKDAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def festivals() -> list[dict]:
    data = yaml.safe_load((ROOT / "configs" / "festivals.yaml").read_text(encoding="utf-8"))
    if data.get("schema_version") != 1:
        raise ValueError("Unsupported festival calendar")
    items = []
    for item in data["festivals"]:
        start, end = (date.fromisoformat(str(d)) for d in item["window"])
        key = date.fromisoformat(str(item["date"]))
        if not start <= key <= end:
            raise ValueError(f"{item['id']}: festival date outside its window")
        items.append({**item, "date": key, "start": start, "end": end})
    return items


def quantile(values: list[float], q: float) -> float:
    ordered = sorted(values)
    position = (len(ordered) - 1) * q
    low = int(position)
    high = min(low + 1, len(ordered) - 1)
    return ordered[low] + (ordered[high] - ordered[low]) * (position - low)


def _r(value: float | None, digits: int = 1) -> float | None:
    return None if value is None else round(value, digits)


@dataclass(frozen=True)
class Offer:
    route: str
    horizon: int
    departure: date
    observed: date
    airline: str
    flight: str
    fare: float
    hour: int | None


def offers(records: list[FlightObservation]) -> list[Offer]:
    """One lowest fare per flight, route, booking window and observation day."""
    routes = {f"{r['origin']}-{r['destination']}" for r in ROUTES}
    best: dict[tuple, Offer] = {}
    for item in records:
        route = f"{item.origin}-{item.destination}"
        if item.is_demo or item.status != ObservationStatus.LIVE or route not in routes or item.horizon_days not in HORIZONS:
            continue
        hour = None
        if item.raw_payload:
            match = re.search(r'"time": "\d{4}-\d\d-\d\d (\d\d):', item.raw_payload)
            hour = int(match[1]) if match else None
        flight = item.flight_number or f"{item.airline}?"
        offer = Offer(route, item.horizon_days, item.departure_date, item.departure_date - timedelta(days=item.horizon_days),
                      item.airline, flight, float(item.total_fare), hour)
        key = (offer.observed, route, offer.horizon, flight)
        if key not in best or offer.fare < best[key].fare or (offer.fare == best[key].fare and offer.hour is not None):
            best[key] = offer
    return list(best.values())


def build_insights(records: list[FlightObservation]) -> dict:
    data = offers(records)
    calendar = festivals()
    route_meta = [{"route": f"{r['origin']}-{r['destination']}", "origin_name": r["origin_name"],
                   "destination_name": r["destination_name"]} for r in ROUTES]
    if not data:
        return {"empty": True, "routes": route_meta, "horizons": list(HORIZONS), "festivals": []}

    # Cells: one route, booking window and departure date (observed once per day).
    cells: dict[tuple[str, int, date], list[Offer]] = defaultdict(list)
    for o in data:
        cells[(o.route, o.horizon, o.departure)].append(o)
    cell_median = {k: median(o.fare for o in v) for k, v in cells.items()}
    by_rh: dict[tuple[str, int], list[float]] = defaultdict(list)
    by_route: dict[str, list[float]] = defaultdict(list)
    for (route, h, _), value in cell_median.items():
        by_rh[(route, h)].append(value)
        by_route[route].append(value)
    typical_rh = {k: median(v) for k, v in by_rh.items()}
    typical_route = {k: median(v) for k, v in by_route.items()}

    def festive(day: date, pad: int = 0) -> bool:
        return any(f["start"] - timedelta(days=pad) <= day <= f["end"] + timedelta(days=pad) for f in calendar)

    # 1. Runway: every departure date against how far ahead it was seen.
    runway = [{"route": route, "horizon": h, "departure": d.isoformat(), "median": round(v),
               "lowest": round(min(o.fare for o in cells[(route, h, d)])), "flights": len(cells[(route, h, d)]),
               "vs_typical": _r(100 * (v / typical_route[route] - 1))}
              for (route, h, d), v in sorted(cell_median.items(), key=lambda kv: (kv[0][0], kv[0][2], kv[0][1]))]

    # 2. Booking curve, on departures seen at every booking window, so the
    #    curve is not mixed with seasonal differences between departure dates.
    curve = []
    common_window = {}
    for meta in route_meta:
        route = meta["route"]
        shared = sorted(set.intersection(*[{d for (r, h, d) in cell_median if r == route and h == hz} for hz in HORIZONS]))
        common_window[route] = [shared[0].isoformat(), shared[-1].isoformat(), len(shared)] if shared else None
        for h in HORIZONS:
            values = [cell_median[(route, h, d)] for d in shared]
            curve.append({"route": route, "horizon": h, "median": round(median(values)) if values else None,
                          "p25": round(quantile(values, .25)) if values else None,
                          "p75": round(quantile(values, .75)) if values else None, "departures": len(values)})

    # 3. Festival premiums and the wave around each festival.
    premiums, waves = [], []
    for f in calendar:
        for meta in route_meta:
            route = meta["route"]
            for h in HORIZONS:
                base_days = [d for (r, hz, d) in cell_median if r == route and hz == h and not festive(d, 3)
                             and (f["start"] - timedelta(days=BASELINE_DAYS) <= d < f["start"]
                                  or f["end"] < d <= f["end"] + timedelta(days=BASELINE_DAYS))]
                window_days = [d for (r, hz, d) in cell_median if r == route and hz == h and f["start"] <= d <= f["end"]]
                if len(base_days) < MIN_BASELINE:
                    continue
                baseline = median(cell_median[(route, h, d)] for d in base_days)
                size = (f["end"] - f["start"]).days + 1
                # Half the window must be observed, so one odd day cannot stand for a festival.
                if 2 * len(window_days) >= size and len(window_days) >= 2:
                    window = median(cell_median[(route, h, d)] for d in window_days)
                    peak_day = max(window_days, key=lambda d: cell_median[(route, h, d)])
                    premiums.append({"festival": f["id"], "route": route, "horizon": h, "premium": _r(100 * (window / baseline - 1)),
                                     "window_median": round(window), "baseline_median": round(baseline),
                                     "peak_departure": peak_day.isoformat(),
                                     "peak_premium": _r(100 * (cell_median[(route, h, peak_day)] / baseline - 1)),
                                     "window_days": len(window_days), "window_size": size,
                                     "baseline_days": len(base_days)})
                for offset in range(-WAVE_DAYS, WAVE_DAYS + 1):
                    d = f["date"] + timedelta(days=offset)
                    if (route, h, d) in cell_median:
                        waves.append({"festival": f["id"], "route": route, "horizon": h, "offset": offset, "departure": d.isoformat(),
                                      "vs_baseline": _r(100 * (cell_median[(route, h, d)] / baseline - 1))})

    # 4. Week rhythm: departure weekday against the route's typical fare, outside festivals.
    weekday_values: dict[tuple[str, int], list[float]] = defaultdict(list)
    for (route, h, d), v in cell_median.items():
        if not festive(d, 3):
            weekday_values[(route, d.weekday())].append(v / typical_rh[(route, h)])
    weekdays = [{"route": route, "weekday": WEEKDAYS[w], "vs_typical": _r(100 * (median(v) - 1)), "departures": len(v)}
                for (route, w), v in sorted(weekday_values.items())]

    # 5. Airline positioning: each flight against the median of its own cell.
    ratios: dict[tuple[str, str], list[float]] = defaultdict(list)
    cheapest: dict[tuple[str, str], int] = defaultdict(int)
    cell_count: dict[tuple[str, str], int] = defaultdict(int)
    for key, items in cells.items():
        middle, low = cell_median[key], min(o.fare for o in items)
        present = {o.airline for o in items}
        for o in items:
            ratios[(key[0], o.airline)].append(o.fare / middle)
        for airline in present:
            cell_count[(key[0], airline)] += 1
            cheapest[(key[0], airline)] += any(o.fare == low and o.airline == airline for o in items)
    airlines = [{"route": route, "airline": airline, "vs_route": _r(100 * (median(v) - 1)), "fares": len(v),
                 "cheapest_share": _r(100 * cheapest[(route, airline)] / cell_count[(route, airline)])}
                for (route, airline), v in sorted(ratios.items()) if len(v) >= 30]

    # 6. Spread of fares on each observation day.
    days: dict[tuple[str, int, date], list[float]] = defaultdict(list)
    for o in data:
        days[(o.route, o.horizon, o.observed)].append(o.fare)
    spread = [{"route": route, "horizon": h, "observed": d.isoformat(), "min": round(min(v)), "p25": round(quantile(v, .25)),
               "median": round(median(v)), "p75": round(quantile(v, .75)), "max": round(max(v)), "flights": len(v)}
              for (route, h, d), v in sorted(days.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2]))]

    # 7. Fare clock: departure hour, only where the source reports it.
    hours: dict[int, list[float]] = defaultdict(list)
    timed_days = set()
    for key, items in cells.items():
        for o in items:
            if o.hour is not None:
                hours[o.hour].append(o.fare / cell_median[key])
                timed_days.add(o.observed)
    clock = [{"hour": h, "vs_typical": _r(100 * (median(hours[h]) - 1)) if hours.get(h) else None, "flights": len(hours.get(h, []))}
             for h in range(24)]

    observed = sorted({o.observed for o in data})
    return {
        "empty": False, "routes": route_meta, "horizons": list(HORIZONS),
        "coverage": {"first_observed": observed[0].isoformat(), "last_observed": observed[-1].isoformat(), "days": len(observed),
                     "fares": len(data), "first_departure": min(o.departure for o in data).isoformat(),
                     "last_departure": max(o.departure for o in data).isoformat(), "timed_days": len(timed_days)},
        "festivals": [{"id": f["id"], "name": f["name"], "date": f["date"].isoformat(), "start": f["start"].isoformat(),
                       "end": f["end"].isoformat(), "source": f["source"]} for f in calendar],
        "typical": [{"route": r, "horizon": h, "median": round(v)} for (r, h), v in sorted(typical_rh.items())],
        "runway": runway, "curve": curve, "curve_window": common_window, "premiums": premiums, "waves": waves,
        "weekdays": weekdays, "airlines": airlines, "spread": spread, "clock": clock,
    }
