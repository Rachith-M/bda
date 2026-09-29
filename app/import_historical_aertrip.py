"""Import the published 5 February 2022 Aertrip research snapshot.

This dataset has a collection *date*, not a collection timestamp. It is kept
outside FlightObservation so the daily index cannot mistake it for a precise
live observation or a longitudinal series.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sqlite3
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path


SOURCE_URL = "https://github.com/dhairya903/Flights-Dataset/blob/master/data.csv"
OBSERVED_DATE = date(2022, 2, 5)
REQUIRED = {
    "Origin", "Destination", "Company", "Departure Time", "Arrival Time",
    "Duration Time", "Flight Price", "Date", "Cabin Class",
}


def parse_rows(path: Path) -> tuple[list[tuple], list[tuple]]:
    rows: list[tuple] = []
    rejected: list[tuple] = []
    with path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames or not REQUIRED.issubset(reader.fieldnames):
            raise ValueError(f"source CSV must contain: {', '.join(sorted(REQUIRED))}")
        for line_number, raw in enumerate(reader, start=2):
            raw_json = json.dumps(raw, ensure_ascii=False, sort_keys=True)
            row_id = hashlib.sha256(f"{SOURCE_URL}|{line_number}|{raw_json}".encode()).hexdigest()
            try:
                if None in raw or any(value is None for value in raw.values()):
                    raise ValueError("malformed CSV row")
                origin = raw["Origin"].strip().upper()
                destination = raw["Destination"].strip().upper()
                airline = raw["Company"].strip()
                cabin = raw["Cabin Class"].strip().upper()
                departure = datetime.strptime(raw["Date"].strip(), "%d-%m-%Y").date()
                departure_time = datetime.strptime(raw["Departure Time"].strip(), "%H:%M").time()
                arrival_time = datetime.strptime(raw["Arrival Time"].strip(), "%H:%M").time()
                price = Decimal(raw["Flight Price"].replace(",", "").strip())
                if (len(origin) != 3 or len(destination) != 3 or origin == destination
                        or not origin.isalpha() or not destination.isalpha()
                        or not airline or cabin != "ECONOMY" or not price.is_finite()
                        or price <= 0 or departure <= OBSERVED_DATE):
                    raise ValueError("invalid route, airline, cabin, fare, or departure date")
                rows.append((
                    row_id, SOURCE_URL, line_number, OBSERVED_DATE.isoformat(),
                    "DATE_ONLY", origin, destination, airline, departure.isoformat(),
                    departure_time.isoformat(timespec="minutes"),
                    arrival_time.isoformat(timespec="minutes"),
                    raw["Duration Time"].strip(), cabin, str(price), "INR",
                    (departure - OBSERVED_DATE).days, raw_json,
                ))
            except (ValueError, InvalidOperation) as exc:
                rejected.append((row_id, SOURCE_URL, line_number, str(exc), raw_json))
    if not rows and not rejected:
        raise ValueError("source CSV contains no records")
    return rows, rejected


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_path", type=Path, help="Unmodified publisher data.csv")
    parser.add_argument("--db", type=Path, default=Path("data/historical-reference.sqlite3"))
    args = parser.parse_args()

    source_bytes = args.csv_path.read_bytes()
    source_sha256 = hashlib.sha256(source_bytes).hexdigest()
    rows, rejected = parse_rows(args.csv_path)
    args.db.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(args.db) as connection:
        connection.execute("""CREATE TABLE IF NOT EXISTS historical_source (
            source_url TEXT PRIMARY KEY, source_sha256 TEXT NOT NULL,
            observed_date TEXT NOT NULL, precision TEXT NOT NULL,
            collection_method TEXT NOT NULL, record_count INTEGER NOT NULL
        )""")
        connection.execute("""CREATE TABLE IF NOT EXISTS historical_fare (
            id TEXT PRIMARY KEY, source_url TEXT NOT NULL, source_row INTEGER NOT NULL,
            observed_date TEXT NOT NULL, observed_time_precision TEXT NOT NULL,
            origin TEXT NOT NULL, destination TEXT NOT NULL, airline TEXT NOT NULL,
            departure_date TEXT NOT NULL, departure_time TEXT NOT NULL,
            arrival_time TEXT NOT NULL, duration_text TEXT NOT NULL,
            cabin TEXT NOT NULL, total_fare TEXT NOT NULL, currency TEXT NOT NULL,
            horizon_days INTEGER NOT NULL, raw_record TEXT NOT NULL
        )""")
        connection.execute("""CREATE TABLE IF NOT EXISTS historical_rejection (
            id TEXT PRIMARY KEY, source_url TEXT NOT NULL, source_row INTEGER NOT NULL,
            reason TEXT NOT NULL, raw_record TEXT NOT NULL
        )""")
        existing = connection.execute(
            "SELECT source_sha256 FROM historical_source WHERE source_url = ?", (SOURCE_URL,)
        ).fetchone()
        if existing and existing[0] != source_sha256:
            raise ValueError("publisher file changed; review the new version before importing")
        connection.execute(
            "INSERT OR IGNORE INTO historical_source VALUES (?, ?, ?, ?, ?, ?)",
            (SOURCE_URL, source_sha256, OBSERVED_DATE.isoformat(), "DATE_ONLY",
             "publisher-reported Aertrip/Selenium scrape", len(rows) + len(rejected)),
        )
        before = connection.total_changes
        connection.executemany(
            "INSERT OR IGNORE INTO historical_fare VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", rows
        )
        inserted = connection.total_changes - before
        connection.executemany(
            "INSERT OR IGNORE INTO historical_rejection VALUES (?,?,?,?,?)", rejected
        )
    print(f"Validated {len(rows)} published fares; stored {inserted} new rows in {args.db}.")
    print(f"Preserved {len(rejected)} rejected source rows with reasons in historical_rejection.")
    print("Collection precision: 2022-02-05 (date only); kept separate from the live index.")


if __name__ == "__main__":
    main()
