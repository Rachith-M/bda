from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ObservationStatus(StrEnum):
    LIVE = "LIVE"
    MISSING = "MISSING"
    SOLD_OUT = "SOLD_OUT"
    PARSER_ERROR = "PARSER_ERROR"
    SOURCE_UNAVAILABLE = "SOURCE_UNAVAILABLE"
    ACCESS_RESTRICTED = "ACCESS_RESTRICTED"
    INVALID = "INVALID"
    OUTLIER = "OUTLIER"
    STALE = "STALE"


class FlightObservation(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    source_id: str = Field(min_length=1)
    parser_version: str = Field(min_length=1)
    observed_at: datetime
    origin: str = Field(pattern=r"^[A-Z]{3}$")
    destination: str = Field(pattern=r"^[A-Z]{3}$")
    departure_date: date
    horizon_days: int = Field(ge=1)
    airline: str = Field(min_length=1)
    flight_number: str | None = None
    cabin: str = "ECONOMY"
    fare_family: str = "BASIC"
    currency: str = "INR"
    base_fare: Decimal | None = None
    taxes: Decimal | None = None
    fees: Decimal | None = None
    total_fare: Decimal | None = None
    status: ObservationStatus = ObservationStatus.LIVE
    is_demo: bool = False
    raw_payload: str | None = None
    # Historical adapters used this fixed specification. Unknown inclusions stay null.
    ticket_type: Literal["ONE_WAY"] = "ONE_WAY"
    passengers: Literal[1] = 1
    stops: Literal[0] = 0
    baggage_included: str | None = None
    refund_or_change_terms: str | None = None
    discount_or_payment_condition: str | None = None
    price_basis: Literal["DISPLAYED_TOTAL", "TOTAL_PAYABLE"] = "DISPLAYED_TOTAL"

    def condition_key(self) -> tuple:
        return (self.baggage_included, self.refund_or_change_terms,
                self.discount_or_payment_condition, self.price_basis)

    @model_validator(mode="after")
    def check_consistency(self) -> "FlightObservation":
        if self.observed_at.tzinfo is None or self.observed_at.utcoffset() is None:
            raise ValueError("observed_at must include a time zone")
        if self.origin == self.destination:
            raise ValueError("origin and destination must differ")
        if (self.departure_date - self.observed_at.date()).days != self.horizon_days:
            raise ValueError("departure date must match booking horizon")
        if self.currency != "INR":
            raise ValueError("initial scope supports INR only")
        if self.status == ObservationStatus.LIVE:
            if self.total_fare is None or self.total_fare <= 0:
                raise ValueError("LIVE fare must be positive")
            for component in (self.base_fare, self.taxes, self.fees):
                if component is not None and component < 0:
                    raise ValueError("fare components cannot be negative")
            if all(component is not None for component in (self.base_fare, self.taxes, self.fees)):
                if abs(self.base_fare + self.taxes + self.fees - self.total_fare) > Decimal("1"):
                    raise ValueError("fare components must reconcile with total fare")
        elif self.total_fare is not None:
            raise ValueError("non-LIVE status must not carry a numeric fare")
        return self
