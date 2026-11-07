"""Collect public Google Flights search results through the optional flights package."""

from __future__ import annotations

import asyncio
from decimal import Decimal, InvalidOperation

from app.models import FlightObservation, ObservationStatus
from app.scrapers.base import AirfareScraper, SearchRequest


class GoogleFlightsScraper(AirfareScraper):
    source_id = "google-flights"
    parser_version = "google-flights-2"

    @staticmethod
    def supported_airports() -> frozenset[str]:
        """Report local library capability without sending a fare request."""
        try:
            from fli.models import Airport
        except ImportError as exc:
            raise RuntimeError('Install the free scraper dependency with pip install -e ".[scrape]"') from exc
        return frozenset(Airport.__members__)

    def _failure(self, request: SearchRequest, status: ObservationStatus) -> list[FlightObservation]:
        return [FlightObservation(
            source_id=self.source_id, parser_version=self.parser_version,
            observed_at=request.observed_at, origin=request.origin, destination=request.destination,
            departure_date=request.departure_date,
            horizon_days=(request.departure_date - request.observed_at.date()).days,
            airline="UNAVAILABLE", status=status,
        )]

    def parse_results(self, request: SearchRequest, results: list | None) -> list[FlightObservation]:
        if results is None or results == []:
            return self._failure(request, ObservationStatus.MISSING)
        observations: dict[str, FlightObservation] = {}
        malformed = False
        for result in results:
            try:
                if result.stops != 0 or len(result.legs) != 1:
                    continue
                leg = result.legs[0]
                if leg.departure_airport.name != request.origin or leg.arrival_airport.name != request.destination:
                    continue
                if leg.departure_datetime.date() != request.departure_date:
                    continue
                if result.currency != "INR" or result.price is None:
                    continue
                price = Decimal(str(result.price))
                if not price.is_finite() or price <= 0:
                    continue
                airline = leg.airline.name.removeprefix("_")
                flight_number = f"{airline}-{leg.flight_number}"
                observation = FlightObservation(
                    source_id=self.source_id, parser_version=self.parser_version,
                    observed_at=request.observed_at, origin=request.origin, destination=request.destination,
                    departure_date=request.departure_date,
                    horizon_days=(request.departure_date - request.observed_at.date()).days,
                    airline=airline, flight_number=flight_number,
                    fare_family="UNSPECIFIED", total_fare=price,
                )
                # Google can return multiple listings for one flight. Keep the lowest
                # quoted payable fare for that flight within this search.
                previous = observations.get(flight_number)
                if previous is None or price < previous.total_fare:
                    observations[flight_number] = observation
            except (AttributeError, TypeError, ValueError, InvalidOperation):
                malformed = True
        if observations:
            return list(observations.values())
        return self._failure(request, ObservationStatus.PARSER_ERROR if malformed else ObservationStatus.MISSING)

    async def collect(self, request: SearchRequest) -> list[FlightObservation]:
        try:
            from fli.models import Airport, FlightSearchFilters, FlightSegment, MaxStops, PassengerInfo, SeatType, SortBy
            from fli.search import SearchFlights
        except ImportError as exc:
            raise RuntimeError('Install the free scraper dependency with pip install -e ".[scrape]"') from exc

        origin = getattr(Airport, request.origin, None)
        destination = getattr(Airport, request.destination, None)
        if origin is None or destination is None:
            return self._failure(request, ObservationStatus.INVALID)
        filters = FlightSearchFilters(
            passenger_info=PassengerInfo(adults=1),
            flight_segments=[FlightSegment(
                departure_airport=[[origin, 0]], arrival_airport=[[destination, 0]],
                travel_date=request.departure_date.isoformat(),
            )],
            seat_type=SeatType.ECONOMY, stops=MaxStops.NON_STOP, sort_by=SortBy.CHEAPEST,
        )
        try:
            results = await asyncio.to_thread(
                SearchFlights().search, filters, currency="INR", language="en-IN", country="IN",
            )
        except Exception:
            return self._failure(request, ObservationStatus.SOURCE_UNAVAILABLE)
        return self.parse_results(request, results)
