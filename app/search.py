"""Exact, read-only fare searches and bounded authorized collection plans.

The browser never starts a web scraper. A plan can be executed locally with the
existing AeronPay adapter after the researcher obtains provider authorization.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.config import HORIZONS, db_path
from app.domestic import known_route
from app.models import FlightObservation, ObservationStatus
from app.scrapers.base import SearchRequest
from app.store import ObservationStore

IST = ZoneInfo("Asia/Kolkata")
SEARCH_HORIZONS = tuple(sorted({*HORIZONS, 21}))


def search_config(records: list[FlightObservation]) -> dict:
    records = data_scope(records)
    return {
        "snapshot_date": max((r.observed_at.astimezone(IST).date() for r in records), default=None),
        "today": datetime.now(IST).date(), "horizons": SEARCH_HORIZONS,
        "sources": sorted({r.source_id for r in records}),
        "live_collection": {"source": "aeronpay", "configured": bool(
            os.getenv("AERONPAY_CLIENT_ID") and os.getenv("AERONPAY_CLIENT_SECRET")),
            "message": "Authorized API credentials and provider permission required; run downloaded plans locally."},
    }


def data_scope(records: list[FlightObservation]) -> list[FlightObservation]:
    return [r for r in records if not r.is_demo] if any(not r.is_demo for r in records) else records


def search_quotes(records: list[FlightObservation], *, route: str, horizon: int = 7,
                  snapshot: date | None = None, source: str = "ALL", airline: str = "ALL") -> dict:
    if not known_route(route):
        raise ValueError("Choose two different airports from the domestic directory")
    if horizon not in SEARCH_HORIZONS:
        raise ValueError("Unsupported domestic booking horizon")
    records = data_scope(records)
    today = datetime.now(IST).date()
    day = snapshot or max((r.observed_at.astimezone(IST).date() for r in records), default=today)
    if day > today:
        raise ValueError("Observation date cannot be in the future")
    departure = day + timedelta(days=horizon)
    scoped = [r for r in records if f"{r.origin}-{r.destination}" == route
              and r.observed_at.astimezone(IST).date() == day and r.horizon_days == horizon
              and r.departure_date == departure and r.cabin == "ECONOMY"
              and (source == "ALL" or r.source_id == source)
              and (airline == "ALL" or r.airline == airline)]
    # Include non-live outcomes in offer deduplication: a later withdrawal must
    # not leave a formerly available fare looking bookable.
    offers: dict[tuple, FlightObservation] = {}
    for r in scoped:
        key = (r.source_id, r.airline, r.flight_number, r.fare_family,
               r.baggage_included, r.refund_or_change_terms, r.discount_or_payment_condition, r.price_basis)
        if key not in offers or offers[key].observed_at < r.observed_at:
            offers[key] = r
    items = []
    for r in sorted(offers.values(), key=lambda r: (r.total_fare is None, r.total_fare or 0, r.source_id)):
        warnings = []
        if r.price_basis != "TOTAL_PAYABLE":
            warnings.append("Displayed source total; mandatory checkout charges are not verified.")
        if any(value is None for value in (r.baggage_included, r.refund_or_change_terms, r.discount_or_payment_condition)) or r.fare_family == "UNSPECIFIED":
            warnings.append("Fare conditions are incomplete; equivalent inclusions cannot be confirmed.")
        if datetime.now(IST) - r.observed_at > timedelta(hours=24):
            warnings.append("Historical quote, more than 24 hours old; current availability is unknown.")
        prior = [p for p in records if p.origin == r.origin and p.destination == r.destination
                 and p.source_id == r.source_id and p.airline == r.airline
                 and p.flight_number == r.flight_number and p.fare_family == r.fare_family
                 and p.cabin == r.cabin and p.horizon_days == horizon and p.status == ObservationStatus.LIVE
                 and p.observed_at.astimezone(IST).date() < day]
        previous = max(prior, key=lambda p: p.observed_at, default=None)
        if previous and previous.condition_key() != r.condition_key():
            warnings.append("Fare conditions changed since the previous observation; keep the products separate.")
        elif previous and r.total_fare is not None and previous.total_fare is not None:
            ratio = r.total_fare / previous.total_fare
            if ratio > 1.5 or ratio < 0.5:
                warnings.append("Price moved more than 50% since the previous observation; review before analysis.")
        item = r.model_dump(mode="json", exclude={"raw_payload"})
        item["warnings"] = warnings
        # A comparison identity, not a new stored series or an index weight.
        item["comparison_group"] = json.dumps([r.source_id, r.airline, r.cabin, r.fare_family,
            r.baggage_included, r.refund_or_change_terms, r.discount_or_payment_condition, r.price_basis])
        items.append(item)
    return {"route": route, "snapshot_date": day, "departure_date": departure, "horizon": horizon,
            "data_mode": "empty" if not records else "demo" if records[0].is_demo else "live",
            "sources_checked": sorted({r.source_id for r in scoped}),
            "state": "OBSERVED" if any(r.status == ObservationStatus.LIVE for r in offers.values()) else "NO_QUOTE" if scoped else "NOT_COLLECTED",
            "items": items, "checked_at": datetime.now(IST)}


class CollectionPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema_version: Literal[1] = 1
    routes: list[str] = Field(min_length=1, max_length=25)
    horizon: int
    ticket_type: Literal["ONE_WAY"] = "ONE_WAY"
    passengers: Literal[1] = 1
    cabin: Literal["ECONOMY"] = "ECONOMY"
    stops: Literal[0] = 0
    currency: Literal["INR"] = "INR"

    @model_validator(mode="after")
    def validate_cells(self):
        if self.horizon not in SEARCH_HORIZONS or any(not known_route(r) for r in self.routes):
            raise ValueError("Unsupported domestic route or horizon")
        if len(self.routes) != len(set(self.routes)):
            raise ValueError("Plan contains duplicate directed routes")
        return self


async def collect_plan(plan: CollectionPlan, scraper, store: ObservationStore) -> int:
    """Sequential single-process runner; no retries or automatic substitutions."""
    if scraper.source_id != "aeronpay":
        raise ValueError("Search plans support only the authorized AeronPay API")
    day = datetime.now(IST).date()
    inserted = 0
    attempted = 0
    errors = 0
    for route in plan.routes:
        if attempted:
            await asyncio.sleep(4)
        stamp = datetime.now(IST)
        if stamp.date() != day:
            break
        prior = [r for r in store.list_observations() if r.source_id == scraper.source_id
                 and r.observed_at.astimezone(IST).date() == day]
        if len({(r.observed_at, r.origin, r.destination, r.horizon_days) for r in prior}) >= 25:
            break
        if any(f"{r.origin}-{r.destination}" == route and r.horizon_days == plan.horizon for r in prior):
            continue
        origin, destination = route.split("-")
        request = SearchRequest(origin=origin, destination=destination,
            departure_date=day+timedelta(days=plan.horizon), observed_at=stamp)
        def failure(status):
            return FlightObservation(source_id=scraper.source_id, parser_version=scraper.parser_version,
                observed_at=stamp, origin=origin, destination=destination, departure_date=request.departure_date,
                horizon_days=plan.horizon, airline="UNKNOWN", status=status)
        try:
            rows = await scraper.collect(request)
        except Exception:
            rows = [failure(ObservationStatus.SOURCE_UNAVAILABLE)]
        if not rows or any(r.origin != origin or r.destination != destination or r.departure_date != request.departure_date
                or r.observed_at != stamp or r.source_id != scraper.source_id or r.is_demo or r.cabin != "ECONOMY" for r in rows):
            rows = [failure(ObservationStatus.PARSER_ERROR)]
        inserted += store.insert_many(rows)
        attempted += 1
        failed = any(r.status in {ObservationStatus.ACCESS_RESTRICTED, ObservationStatus.SOURCE_UNAVAILABLE, ObservationStatus.PARSER_ERROR} for r in rows)
        errors = errors+1 if failed else 0
        print(f"{route} T+{plan.horizon}: {', '.join(sorted({r.status.value for r in rows}))}", flush=True)
        if errors >= 2 or any(r.status == ObservationStatus.ACCESS_RESTRICTED for r in rows):
            break
    return inserted


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path)
    args = parser.parse_args()
    plan = CollectionPlan.model_validate_json(args.plan.read_text(encoding="utf-8"))
    from app.scrapers.otas.aeronpay import AeronPayScraper
    client_id, secret = os.getenv("AERONPAY_CLIENT_ID", ""), os.getenv("AERONPAY_CLIENT_SECRET", "")
    if not client_id or not secret:
        parser.error("Configure authorized AERONPAY_CLIENT_ID and AERONPAY_CLIENT_SECRET first")
    print("Use only within the provider's authorized terms and quota; run one collector at a time.")
    print(f"Stored {asyncio.run(collect_plan(plan, AeronPayScraper(client_id, secret), ObservationStore(db_path())))} observations.")


if __name__ == "__main__":
    main()
