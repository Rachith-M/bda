"""Read the preserved MoSPI airfare CPI series as an external benchmark."""

from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path

SOURCE_URL = "https://api.mospi.gov.in/api/cpi/getItemIndex?base_year=2012&series=Current&item_code=6.1.03.3.2.07.0&Format=JSON&limit=200"
DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "mospi-airfare-cpi-2012.json"
ITEM_NAME = "Air Fare (normal): Economy Class(adult)"
MONTHS = {name: number for number, name in enumerate(
    ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"), 1
)}


def parse_payload(payload: dict) -> list[dict]:
    if payload.get("statusCode") is not True or not isinstance(payload.get("data"), list):
        raise ValueError("MoSPI response is not a successful item-index dataset")
    records = payload["data"]
    if not records:
        raise ValueError("MoSPI airfare item series is empty")
    expected = payload.get("meta_data", {}).get("totalRecords")
    if expected != len(records):
        raise ValueError("MoSPI airfare item series is incomplete")
    points: dict[str, dict] = {}
    for record in records:
        if record.get("baseyear") != "2012" or record.get("item") != ITEM_NAME:
            raise ValueError("MoSPI response contains another item or base year")
        month = MONTHS.get(record.get("month"))
        if month is None:
            raise ValueError("MoSPI response contains an unknown month")
        year = int(record["year"])
        period = date(year, month, 1).isoformat()
        value = float(record["index"])
        if not math.isfinite(value) or value <= 0:
            raise ValueError("MoSPI response contains an invalid index")
        if period in points:
            raise ValueError("MoSPI response contains a duplicate month")
        points[period] = {"date": period, "index": value, "status": record.get("status")}
    return [points[key] for key in sorted(points)]


def read_benchmark(path: Path = DATA_PATH) -> dict:
    payload = json.loads(path.read_text(encoding="utf-8"))
    points = parse_payload(payload)
    return {
        "source": "MoSPI Consumer Price Index",
        "source_url": SOURCE_URL,
        "item": ITEM_NAME,
        "base_year": "2012",
        "frequency": "monthly",
        "points": points,
    }
