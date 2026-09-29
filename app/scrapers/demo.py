from __future__ import annotations

import hashlib
import json
from decimal import Decimal

from app.models import FlightObservation, ObservationStatus
from app.scrapers.base import AirfareScraper, SearchRequest


class MockAirfareScraper(AirfareScraper):
    source_id = "demo-simulator"
    parser_version = "demo-1"
    airlines = ("IndiGo", "Air India", "Akasa Air")
    route_base = {
        "DEL-BOM": 5100,
        "DEL-BLR": 6100,
        "BOM-BLR": 4800,
        "DEL-CCU": 5900,
        "BLR-HYD": 3400,
    }

    async def collect(self, request: SearchRequest) -> list[FlightObservation]:
        route = f"{request.origin}-{request.destination}"
        if route not in self.route_base:
            raise ValueError(f"demo route not configured: {route}")
        horizon = (request.departure_date - request.observed_at.date()).days
        observations: list[FlightObservation] = []
        for airline_index, airline in enumerate(self.airlines):
            seed = f"{route}|{request.observed_at.date()}|{horizon}|{airline}".encode()
            number = int.from_bytes(hashlib.sha256(seed).digest()[:4], "big")
            missing = number % 37 == 0
            daily_wave = ((request.observed_at.date().toordinal() % 13) - 6) * 64
            horizon_factor = {1: 1.62, 7: 1.22, 15: 1.05, 30: 0.91, 45: 0.83}.get(horizon, 1.0)
            variation = (number % 1001) - 500
            base = max(1200, round(self.route_base[route] * horizon_factor + daily_wave + variation + airline_index * 135))
            taxes = round(base * 0.12)
            fees = 145
            payload = {"demo_formula": self.parser_version, "seed": seed.decode(), "missing": missing}
            observations.append(
                FlightObservation(
                    source_id=self.source_id,
                    parser_version=self.parser_version,
                    observed_at=request.observed_at,
                    origin=request.origin,
                    destination=request.destination,
                    departure_date=request.departure_date,
                    horizon_days=horizon,
                    airline=airline,
                    flight_number=f"{('6E', 'AI', 'QP')[airline_index]}-{100 + (number % 800)}",
                    base_fare=None if missing else Decimal(base),
                    taxes=None if missing else Decimal(taxes),
                    fees=None if missing else Decimal(fees),
                    total_fare=None if missing else Decimal(base + taxes + fees),
                    status=ObservationStatus.SOLD_OUT if missing else ObservationStatus.LIVE,
                    is_demo=True,
                    raw_payload=json.dumps(payload),
                )
            )
        return observations
