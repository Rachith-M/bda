"""SerpApi's documented Google Flights search, mapped to canonical observations."""

from __future__ import annotations

import asyncio
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from decimal import Decimal, InvalidOperation

from app.config import ROOT
from app.models import FlightObservation, ObservationStatus
from app.scrapers.base import AirfareScraper, SearchRequest

KEY_NAMES = ("SERPAPI_API_KEY", "SERP_API_KEY")
NO_RESULTS = "hasn't returned any results"


def api_key(env_file=ROOT / ".env") -> str:
    """Read the key from the environment, then from the ignored local .env file."""
    for name in KEY_NAMES:
        if os.getenv(name):
            return os.environ[name].strip()
    if env_file.is_file():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() in KEY_NAMES and value.strip():
                return value.strip().strip("\"'")
    return ""


class SerpApiFlightsScraper(AirfareScraper):
    source_id = "serpapi-google-flights"
    parser_version = "serpapi-google-flights-1"
    base = "https://serpapi.com"

    def __init__(self, key: str):
        if not key:
            raise ValueError(f"Set {KEY_NAMES[0]} in the local .env file")
        self._key = key

    def _get(self, path: str, params: dict) -> tuple[int, dict]:
        # The provider takes its key in the query string, so never log or re-raise URLs.
        url = f"{self.base}/{path}?{urllib.parse.urlencode({**params, 'api_key': self._key})}"
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                return response.status, json.load(response)
        except urllib.error.HTTPError as error:
            return error.code, {}
        except (OSError, ValueError):
            return 0, {}

    def quota(self) -> tuple[int | None, date | None]:
        """Remaining plan searches and the renewal date. This lookup does not consume one."""
        _, account = self._get("account.json", {})
        left = account.get("total_searches_left")
        try:
            renewal = date.fromisoformat(account.get("plan_renewal_date"))
        except (TypeError, ValueError):
            renewal = None
        return left if isinstance(left, int) else None, renewal

    def searches_left(self) -> int | None:
        return self.quota()[0]

    def _failure(self, request: SearchRequest, status: ObservationStatus) -> list[FlightObservation]:
        return [FlightObservation(
            source_id=self.source_id, parser_version=self.parser_version,
            observed_at=request.observed_at, origin=request.origin, destination=request.destination,
            departure_date=request.departure_date,
            horizon_days=(request.departure_date - request.observed_at.date()).days,
            airline="UNAVAILABLE", fare_family="UNSPECIFIED", status=status,
        )]

    def parse_response(self, request: SearchRequest, payload: dict) -> list[FlightObservation]:
        if not isinstance(payload, dict):
            return self._failure(request, ObservationStatus.PARSER_ERROR)
        if payload.get("error"):
            # Only the provider's explicit "no results" is an absent fare.
            empty = NO_RESULTS in str(payload["error"])
            return self._failure(request, ObservationStatus.MISSING if empty else ObservationStatus.SOURCE_UNAVAILABLE)
        if "best_flights" not in payload and "other_flights" not in payload:
            return self._failure(request, ObservationStatus.PARSER_ERROR)
        if (payload.get("search_parameters") or {}).get("currency") != "INR":
            return self._failure(request, ObservationStatus.PARSER_ERROR)
        observations: dict[str, FlightObservation] = {}
        malformed = False
        for offer in [*(payload.get("best_flights") or []), *(payload.get("other_flights") or [])]:
            try:
                if len(offer["flights"]) != 1 or offer.get("price") is None:
                    continue  # An unpriced listing is not a zero fare.
                leg = offer["flights"][0]
                if (leg["departure_airport"]["id"], leg["arrival_airport"]["id"]) != (request.origin, request.destination):
                    continue
                if leg["departure_airport"]["time"][:10] != request.departure_date.isoformat() or leg["travel_class"] != "Economy":
                    continue
                match = re.fullmatch(r"([A-Z0-9]{2})\s*(\d{1,4}[A-Z]?)", leg["flight_number"])
                price = Decimal(str(offer["price"]))
                if not match or not price.is_finite() or price <= 0:
                    malformed = True
                    continue
                number = f"{match[1]}-{match[2]}"
                if number in observations and observations[number].total_fare <= price:
                    continue
                observations[number] = FlightObservation(
                    source_id=self.source_id, parser_version=self.parser_version,
                    observed_at=request.observed_at, origin=request.origin, destination=request.destination,
                    departure_date=request.departure_date,
                    horizon_days=(request.departure_date - request.observed_at.date()).days,
                    airline=match[1], flight_number=number, fare_family="UNSPECIFIED", total_fare=price,
                    raw_payload=json.dumps({"flight": {k: leg.get(k) for k in (
                        "flight_number", "airline", "travel_class", "departure_airport", "arrival_airport", "duration")},
                        "price": offer["price"], "type": offer.get("type")}, ensure_ascii=False),
                )
            except (AttributeError, KeyError, TypeError, ValueError, InvalidOperation):
                malformed = True
        if observations:
            return list(observations.values())
        return self._failure(request, ObservationStatus.PARSER_ERROR if malformed else ObservationStatus.MISSING)

    async def collect(self, request: SearchRequest) -> list[FlightObservation]:
        code, payload = await asyncio.to_thread(self._get, "search.json", {
            "engine": "google_flights", "departure_id": request.origin, "arrival_id": request.destination,
            "outbound_date": request.departure_date.isoformat(), "type": 2, "stops": 1, "travel_class": 1,
            "adults": 1, "currency": "INR", "gl": "in", "hl": "en",
        })
        if code in (401, 403):
            return self._failure(request, ObservationStatus.ACCESS_RESTRICTED)
        if code != 200:
            return self._failure(request, ObservationStatus.SOURCE_UNAVAILABLE)
        return self.parse_response(request, payload)
