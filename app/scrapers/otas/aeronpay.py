"""Optional adapter for AeronPay's documented Indian flight-search API."""

from __future__ import annotations

import json
from decimal import Decimal

import httpx

from app.models import FlightObservation, ObservationStatus
from app.scrapers.base import AirfareScraper, SearchRequest


class AeronPayScraper(AirfareScraper):
    source_id = "aeronpay"
    parser_version = "aeronpay-1"
    endpoint = "https://api.aeronpay.in/api/serviceapi-prod/api/flight/search"

    def __init__(self, client_id: str, client_secret: str):
        if not client_id or not client_secret:
            raise ValueError("AeronPay client ID and secret are required")
        self._client_id = client_id
        self._client_secret = client_secret

    def _failure(self, request: SearchRequest, status: ObservationStatus) -> list[FlightObservation]:
        return [FlightObservation(
            source_id=self.source_id, parser_version=self.parser_version,
            observed_at=request.observed_at, origin=request.origin, destination=request.destination,
            departure_date=request.departure_date,
            horizon_days=(request.departure_date - request.observed_at.date()).days,
            airline="UNAVAILABLE", status=status,
        )]

    def parse_response(self, request: SearchRequest, payload: dict) -> list[FlightObservation]:
        if not isinstance(payload, dict):
            return self._failure(request, ObservationStatus.PARSER_ERROR)
        if payload.get("status") != "SUCCESS":
            return self._failure(request, ObservationStatus.SOURCE_UNAVAILABLE)
        data = payload.get("data")
        if not isinstance(data, dict) or not isinstance(data.get("result"), list):
            return self._failure(request, ObservationStatus.PARSER_ERROR)
        observations: list[FlightObservation] = []
        for offer in data["result"]:
            try:
                if not isinstance(offer, dict):
                    continue
                fare_type = str(offer.get("fare_type") or "REGULAR")
                if any(label in fare_type.lower() for label in ("senior", "student", "armed", "military")):
                    continue
                segments = offer.get("segments") or []
                if len(segments) != 1:
                    continue
                segment = segments[0]
                origin = segment["origin"]
                destination = segment["destination"]
                if origin["airport_code"] != request.origin or destination["airport_code"] != request.destination:
                    continue
                if str(origin["departure_time"])[:10] != request.departure_date.isoformat():
                    continue
                fare = offer["fare"]
                if fare["currency"] != "INR":
                    continue
                base = Decimal(str(fare["basefare"]))
                taxes = Decimal(str(fare["tax_and_surcharges"]))
                total = Decimal(str(fare["total_fare"]))
                airline_code = segment["airline_code"]
                flight_number = f"{airline_code}-{segment['flight_number']}"
                observations.append(FlightObservation(
                    source_id=self.source_id, parser_version=self.parser_version,
                    observed_at=request.observed_at, origin=request.origin, destination=request.destination,
                    departure_date=request.departure_date,
                    horizon_days=(request.departure_date - request.observed_at.date()).days,
                    airline=segment.get("airline_name") or offer.get("source") or airline_code,
                    flight_number=flight_number, fare_family=segment.get("flight_class") or fare_type,
                    base_fare=base, taxes=taxes, fees=Decimal(0), total_fare=total,
                    raw_payload=json.dumps({"segment": segment, "fare": fare, "fare_type": fare_type}, ensure_ascii=False),
                ))
            except (KeyError, TypeError, ValueError, ArithmeticError):
                # One malformed offer must not discard valid offers from the same response.
                continue
        return observations or self._failure(request, ObservationStatus.MISSING)

    async def collect(self, request: SearchRequest) -> list[FlightObservation]:
        body = {
            "client_referenceId": f"APX-{request.observed_at.strftime('%Y%m%d%H%M%S')}-{request.origin}{request.destination}",
            "journey_type": "oneway", "adults": 1, "children": 0, "infants": 0,
            "direct_flight": True, "onestop_flight": False,
            "journeys": [{
                "origin": request.origin, "destination": request.destination,
                "cabin_class": "economy", "departure_date": request.departure_date.isoformat(),
            }],
        }
        headers = {"client-id": self._client_id, "client-secret": self._client_secret, "Content-Type": "application/json"}
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                response = await client.post(self.endpoint, headers=headers, json=body)
            if response.status_code in (401, 403):
                return self._failure(request, ObservationStatus.ACCESS_RESTRICTED)
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError):
            return self._failure(request, ObservationStatus.SOURCE_UNAVAILABLE)
        return self.parse_response(request, payload)
