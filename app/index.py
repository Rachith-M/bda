from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal
from statistics import geometric_mean, median

from app.config import HORIZONS, ROUTES
from app.models import FlightObservation, ObservationStatus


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
    observations: list[FlightObservation], horizon: int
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
        reference_day = min(day_set)
        baseline = {
            key[2:]: price for key, price in cell_medians.items()
            if key[0] == reference_day and key[1] == route
        }
        for day in sorted(day_set):
            relatives = [
                float(price / baseline[key[2:]])
                for key, price in cell_medians.items()
                if key[0] == day and key[1] == route and key[2:] in baseline
            ]
            if relatives:
                indices[(day, route)] = round(100 * geometric_mean(relatives), 3)
    return indices


def _round(value: Decimal | float | int | None, digits: int = 1) -> float | None:
    return None if value is None else round(float(value), digits)


def build_dashboard(
    observations: list[FlightObservation], horizon: int = 7,
    route: str = "ALL", airline: str = "ALL",
) -> dict:
    if horizon not in HORIZONS:
        raise ValueError("unsupported booking horizon")
    configured_routes = [f"{r['origin']}-{r['destination']}" for r in ROUTES]
    if route != "ALL" and route not in configured_routes:
        raise ValueError("unsupported route")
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
    if airline != "ALL":
        observations = [item for item in observations if item.airline == airline]
    source_ids = sorted({item.source_id for item in observations if item.status == ObservationStatus.LIVE})
    fares = _representative_fares(observations, horizon)
    lowest_fares: dict[tuple[date, str], Decimal] = {}
    for item in _daily_offers(observations, horizon):
        if item.total_fare is not None:
            key = (item.observed_at.date(), f"{item.origin}-{item.destination}")
            lowest_fares[key] = min(lowest_fares.get(key, item.total_fare), item.total_fare)
    route_indices = _matched_route_indices(observations, horizon)
    days = sorted({day for day, key_route in route_indices if key_route in selected_routes})
    trend = []
    for day in days:
        relatives = [
            route_indices[(day, key_route)]
            for key_route in selected_routes
            if (day, key_route) in route_indices
        ]
        if relatives:
            trend.append({
                "date": day.isoformat(),
                "index": _round(sum(relatives) / len(relatives)),
                "coverage": len(relatives),
                "total_routes": len(selected_routes),
            })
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
        if latest_day is None:
            average = None
        else:
            present = [value_fares[(latest_day, r)] for r in selected_routes if (latest_day, r) in value_fares]
            average = sum(present) / len(present) if present else None
        horizon_rows.append({"horizon": value, "fare": _round(average, 0)})
    latest_observations = [
        item for item in observations
        if latest_day is not None and item.observed_at.date() == latest_day
        and item.horizon_days == horizon
        and (route == "ALL" or f"{item.origin}-{item.destination}" == route)
    ]
    statuses = Counter(item.status.value for item in latest_observations)
    data_modes = {item.is_demo for item in observations}
    mode = "demo" if data_modes == {True} else "live" if data_modes == {False} else "empty"
    return {
        "data_mode": mode,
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
