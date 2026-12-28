from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, timedelta
from decimal import Decimal
from statistics import geometric_mean, median

from app.config import HORIZONS, INDEX_SERIES, PRIMARY_SOURCE, ROUTES
from app.models import FlightObservation, ObservationStatus

# A missing route is estimated from its last value for at most this long. Ten days
# spans the gap between two collections of the windows searched four times a month.
MAX_CARRY_DAYS = 10
MAJOR_AIRLINE_SHARE = 0.10


def _daily_offers(
    observations: list[FlightObservation], horizon: int
) -> list[FlightObservation]:
    # The latest quote wins if one offer was observed more than once in a day.
    offers: dict[tuple, FlightObservation] = {}
    for item in observations:
        if item.horizon_days != horizon or item.status != ObservationStatus.LIVE or item.cabin != "ECONOMY":
            continue
        route = f"{item.origin}-{item.destination}"
        key = (item.observed_at.date(), route, item.source_id, item.flight_number or item.airline, item.cabin, item.fare_family, item.condition_key())
        if key not in offers or item.observed_at > offers[key].observed_at:
            offers[key] = item
    return list(offers.values())


def _representative_fares(
    observations: list[FlightObservation], horizon: int
) -> dict[tuple[date, str], Decimal]:
    grouped: dict[tuple[date, str], list[Decimal]] = defaultdict(list)
    for item in _daily_offers(observations, horizon):
        if item.total_fare is not None:
            grouped[(item.observed_at.date(), f"{item.origin}-{item.destination}")].append(item.total_fare)
    return {key: Decimal(median(values)) for key, values in grouped.items()}


def _matched_route_indices(
    observations: list[FlightObservation], horizon: int, base: tuple[date, date] | None = None
) -> dict[tuple[date, str], float]:
    # Match source, carrier, cabin, and fare family. Flights can change numbers
    # while the comparable product category stays available.
    offers: dict[tuple, FlightObservation] = {}
    for item in observations:
        if item.horizon_days != horizon or item.status != ObservationStatus.LIVE or item.cabin != "ECONOMY":
            continue
        route = f"{item.origin}-{item.destination}"
        key = (
            item.observed_at.date(), route, item.source_id, item.airline,
            item.flight_number or "", item.fare_family,
            item.cabin, item.condition_key(),
        )
        if key not in offers or item.observed_at > offers[key].observed_at:
            offers[key] = item
    cell_prices: dict[tuple, list[Decimal]] = defaultdict(list)
    for (_, route, *_), item in offers.items():
        if item.total_fare is not None:
            cell = (
                item.observed_at.date(), route, item.source_id, item.airline,
                item.cabin, item.fare_family,
                item.condition_key(),
            )
            cell_prices[cell].append(item.total_fare)
    cell_medians = {key: Decimal(median(prices)) for key, prices in cell_prices.items()}
    route_days: dict[str, set[date]] = defaultdict(set)
    for day, route, *_ in cell_medians:
        route_days[route].add(day)
    indices: dict[tuple[date, str], float] = {}
    for route, day_set in route_days.items():
        # A base period uses each group's geometric mean over it. Without one, or
        # before a window has fares in it, the first observed day is the base.
        base_days = {day for day in day_set if base and base[0] <= day <= base[1]} or {min(day_set)}
        base_prices: dict[tuple, list[Decimal]] = defaultdict(list)
        for key, price in cell_medians.items():
            if key[0] in base_days and key[1] == route:
                base_prices[key[2:]].append(price)
        baseline = {key: prices[0] if len(prices) == 1 else Decimal(geometric_mean(prices))
                    for key, prices in base_prices.items()}
        for day in sorted(day_set):
            relatives = [
                float(price / baseline[key[2:]])
                for key, price in cell_medians.items()
                if key[0] == day and key[1] == route and key[2:] in baseline
            ]
            if relatives:
                indices[(day, route)] = round(100 * geometric_mean(relatives), 3)
    return indices


def _estimated_routes(route_indices: dict[tuple[date, str], float], routes: list[str], day: date) -> dict[str, float]:
    """Move each missing route's last observed index by the change in the routes seen on both days."""
    estimates = {}
    for route in routes:
        if (day, route) in route_indices:
            continue
        earlier = [d for d, r in route_indices if r == route and day - timedelta(days=MAX_CARRY_DAYS) <= d < day]
        if not earlier:
            continue
        last = max(earlier)
        moves = [route_indices[(day, r)] / route_indices[(last, r)] for r in routes
                 if (day, r) in route_indices and (last, r) in route_indices]
        if moves:
            estimates[route] = route_indices[(last, route)] * geometric_mean(moves)
    return estimates


def _missing_airlines(observations: list[FlightObservation], horizon: int, routes: list[str]) -> list[str]:
    """Airlines with a real share of recent quotes and none on the latest day with fares."""
    quotes: dict[date, Counter] = defaultdict(Counter)
    for item in observations:
        if item.horizon_days == horizon and item.status == ObservationStatus.LIVE and f"{item.origin}-{item.destination}" in routes:
            quotes[item.observed_at.date()][item.airline] += 1
    if len(quotes) < 2:
        return []
    *earlier, latest = sorted(quotes)
    recent = sum((quotes[day] for day in earlier[-7:]), Counter())
    return sorted(code for code, count in recent.items()
                  if count >= MAJOR_AIRLINE_SHARE * recent.total() and not quotes[latest][code])


def _in_series(item: FlightObservation, source: str) -> bool:
    series = INDEX_SERIES.get(source, {})
    start = series.get("window_starts", {}).get(item.horizon_days, series.get("start", date.min))
    return item.source_id == source and not item.is_demo and item.observed_at.date() >= start


def index_sources(observations: list[FlightObservation]) -> list[str]:
    """Configured index sources with live basket fares, the primary one first."""
    routes = {f"{r['origin']}-{r['destination']}" for r in ROUTES}
    seen = {item.source_id for item in observations
            if item.status == ObservationStatus.LIVE and f"{item.origin}-{item.destination}" in routes
            and _in_series(item, item.source_id)}
    return sorted(seen & INDEX_SERIES.keys(), key=lambda source: (source != PRIMARY_SOURCE, source))


def _round(value: Decimal | float | int | None, digits: int = 1) -> float | None:
    return None if value is None else round(float(value), digits)


def build_dashboard(
    observations: list[FlightObservation], horizon: int = 7,
    route: str = "ALL", airline: str = "ALL", source: str | None = None,
) -> dict:
    """Build one view. With a source, use only its fares and its configured method."""
    if horizon not in HORIZONS:
        raise ValueError("unsupported booking horizon")
    configured_routes = [f"{r['origin']}-{r['destination']}" for r in ROUTES]
    if route != "ALL" and route not in configured_routes:
        raise ValueError("unsupported route")
    series = {}
    if source is not None:
        if source not in INDEX_SERIES:
            raise ValueError("unsupported index source")
        series = INDEX_SERIES[source]
        observations = [item for item in observations if _in_series(item, source)]
    base = tuple(series["base"]) if "base" in series else None
    estimate = bool(series.get("impute_routes"))
    # Historical demo rows may coexist with future live rows in one store. Never combine them.
    if any(not item.is_demo for item in observations):
        observations = [item for item in observations if not item.is_demo]
    # Discovery can share this store without entering the fixed research basket,
    # including its quote counts, statuses and source metadata.
    observations = [item for item in observations
                    if f"{item.origin}-{item.destination}" in configured_routes]
    selected_routes = configured_routes if route == "ALL" else [route]
    collection_days = [
        item.observed_at.date() for item in observations
        if item.horizon_days == horizon
        and f"{item.origin}-{item.destination}" in selected_routes
    ]
    collection_day = max(collection_days, default=None)
    collection_observations = [
        item for item in observations
        if collection_day is not None and item.observed_at.date() == collection_day
        and item.horizon_days == horizon
        and f"{item.origin}-{item.destination}" in selected_routes
    ]
    collection_statuses = Counter(item.status.value for item in collection_observations)
    available_airlines = sorted({
        item.airline for item in observations
        if item.status == ObservationStatus.LIVE and item.horizon_days == horizon
        and f"{item.origin}-{item.destination}" in selected_routes
    })
    if airline != "ALL" and airline not in available_airlines:
        raise ValueError("airline has no quotes for this route and horizon")
    missing_airlines = _missing_airlines(observations, horizon, selected_routes)
    if airline != "ALL":
        observations = [item for item in observations if item.airline == airline]
    source_ids = sorted({item.source_id for item in observations if item.status == ObservationStatus.LIVE})
    fares = _representative_fares(observations, horizon)
    lowest_fares: dict[tuple[date, str], Decimal] = {}
    for item in _daily_offers(observations, horizon):
        if item.total_fare is not None:
            key = (item.observed_at.date(), f"{item.origin}-{item.destination}")
            lowest_fares[key] = min(lowest_fares.get(key, item.total_fare), item.total_fare)
    route_indices = _matched_route_indices(observations, horizon, base)
    days = sorted({day for day, key_route in route_indices if key_route in selected_routes})
    priced_routes = {key_route for _, key_route in route_indices if key_route in selected_routes}
    trend = []
    for day in days:
        relatives = [
            route_indices[(day, key_route)]
            for key_route in selected_routes
            if (day, key_route) in route_indices
        ]
        observed = len(relatives)
        if estimate:
            if 2 * observed < len(priced_routes):
                continue  # Too few routes to speak for the basket.
            relatives += _estimated_routes(route_indices, selected_routes, day).values()
        if relatives:
            trend.append({
                "date": day.isoformat(),
                "index": _round(sum(relatives) / len(relatives)),
                "coverage": observed,
                "estimated": len(relatives) - observed,
                "total_routes": len(selected_routes),
            })
    if estimate:
        days = [date.fromisoformat(point["date"]) for point in trend]
    latest_day = days[-1] if days else None
    previous_index = trend[-2]["index"] if len(trend) > 1 else None
    latest_index = trend[-1]["index"] if trend else None
    change = (latest_index - previous_index) if latest_index is not None and previous_index is not None else None
    route_rows = []
    for r in ROUTES:
        key_route = f"{r['origin']}-{r['destination']}"
        if route != "ALL" and key_route != route:
            continue
        fare = fares.get((latest_day, key_route)) if latest_day else None
        index = route_indices.get((latest_day, key_route)) if latest_day else None
        route_rows.append({
            "route": key_route,
            "origin": r["origin"], "destination": r["destination"],
            "origin_name": r["origin_name"], "destination_name": r["destination_name"],
            "origin_xy": r["origin_xy"], "destination_xy": r["destination_xy"],
            "fare": _round(fare, 0), "index": _round(index),
            "lowest_fare": _round(lowest_fares.get((latest_day, key_route)), 2) if latest_day else None,
            "available": fare is not None,
            "airlines": sorted({
                item.airline for item in observations
                if latest_day is not None and item.observed_at.date() == latest_day
                and item.horizon_days == horizon and item.status == ObservationStatus.LIVE
                and f"{item.origin}-{item.destination}" == key_route
            }),
        })
    horizon_rows = []
    for value in HORIZONS:
        value_fares = _representative_fares(observations, value)
        # A series whose windows are collected on different days shows each window's latest day.
        fare_day = latest_day
        if estimate:
            seen = Counter(day for day, key_route in value_fares if key_route in selected_routes)
            fare_day = max((day for day, count in seen.items() if 2 * count >= max(seen.values())), default=None)
        present = [value_fares[(fare_day, r)] for r in selected_routes if (fare_day, r) in value_fares]
        average = sum(present) / len(present) if present else None
        horizon_rows.append({"horizon": value, "fare": _round(average, 0),
                             "date": fare_day.isoformat() if present else None})
    latest_observations = [
        item for item in observations
        if latest_day is not None and item.observed_at.date() == latest_day
        and item.horizon_days == horizon
        and (route == "ALL" or f"{item.origin}-{item.destination}" == route)
    ]
    statuses = Counter(item.status.value for item in latest_observations)
    data_modes = {item.is_demo for item in observations}
    mode = "demo" if data_modes == {True} else "live" if data_modes == {False} else "empty"
    in_base = bool(base) and any(base[0] <= day <= base[1] for day in days)
    base_start, base_end = base if in_base else (days[0], days[0]) if days else (None, None)
    return {
        "data_mode": mode,
        "source": source,
        "base_start": base_start.isoformat() if base_start else None,
        "base_end": base_end.isoformat() if base_end else None,
        "missing_airlines": missing_airlines,
        "reference_date": days[0].isoformat() if days else None,
        "latest_date": latest_day.isoformat() if latest_day else None,
        "collection_date": collection_day.isoformat() if collection_day else None,
        "latest_collection_has_no_index": collection_day is not None and collection_day != latest_day,
        "collection_statuses": dict(collection_statuses),
        "horizon": horizon,
        "route": route,
        "airline": airline,
        "available_airlines": available_airlines,
        "source_ids": source_ids,
        "summary": {
            "index": latest_index,
            "change_points": _round(change),
            "observations": len(latest_observations),
            "valid_quotes": statuses.get("LIVE", 0),
            "coverage": trend[-1]["coverage"] if trend else 0,
            "total_routes": len(selected_routes),
        },
        "trend": trend,
        "routes": route_rows,
        "horizons": horizon_rows,
        "statuses": dict(statuses),
    }
