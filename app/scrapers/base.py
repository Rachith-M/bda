from abc import ABC, abstractmethod
from datetime import date, datetime

from pydantic import BaseModel, Field, model_validator

from app.models import FlightObservation


class SearchRequest(BaseModel):
    origin: str = Field(pattern=r"^[A-Z]{3}$")
    destination: str = Field(pattern=r"^[A-Z]{3}$")
    departure_date: date
    observed_at: datetime

    @model_validator(mode="after")
    def check_dates(self) -> "SearchRequest":
        if self.origin == self.destination:
            raise ValueError("origin and destination must differ")
        if self.observed_at.tzinfo is None:
            raise ValueError("observed_at must include a time zone")
        if self.departure_date <= self.observed_at.date():
            raise ValueError("departure date must be in the future")
        return self


class AirfareScraper(ABC):
    source_id: str
    parser_version: str

    @abstractmethod
    async def collect(self, request: SearchRequest) -> list[FlightObservation]:
        """Return observations for one route and departure date."""
