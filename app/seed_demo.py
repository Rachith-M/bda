from __future__ import annotations

import asyncio
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.config import HORIZONS, ROUTES, db_path
from app.scrapers.base import SearchRequest
from app.scrapers.demo import MockAirfareScraper
from app.store import ObservationStore


async def seed(days: int = 31) -> tuple[int, int]:
    store = ObservationStore(db_path())
    scraper = MockAirfareScraper()
    today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    inserted = 0
    for offset in range(days - 1, -1, -1):
        observed_at = datetime.combine(today - timedelta(days=offset), time(9), ZoneInfo("Asia/Kolkata"))
        for route in ROUTES:
            for horizon in HORIZONS:
                request = SearchRequest(
                    origin=route["origin"], destination=route["destination"],
                    departure_date=observed_at.date() + timedelta(days=horizon), observed_at=observed_at,
                )
                inserted += store.insert_many(await scraper.collect(request))
    return inserted, store.count()


if __name__ == "__main__":
    added, total = asyncio.run(seed())
    print(f"Seeded {added} demo observations. Store total: {total}. Source: demo-simulator.")
