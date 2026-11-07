"""Build a provenance-labelled Indian airport directory from an OurAirports CSV."""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
import re
from datetime import datetime, timezone
from pathlib import Path

SOURCE_URL = "https://davidmegginson.github.io/ourairports-data/airports.csv"
TERMS_URL = "https://ourairports.com/data/"


def parse_airports(raw: bytes) -> list[dict]:
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
    required = {"id", "ident", "iso_country", "scheduled_service", "type", "iata_code", "name", "municipality", "latitude_deg", "longitude_deg", "iso_region"}
    if not required.issubset(reader.fieldnames or []):
        raise ValueError("OurAirports CSV is missing required columns")
    airports = {}
    for row in reader:
        if row["iso_country"] != "IN" or row["scheduled_service"] != "yes" or row["type"] not in {"small_airport", "medium_airport", "large_airport"}:
            continue
        code = row["iata_code"]
        if not re.fullmatch("[A-Z]{3}", code):
            continue
        lat, lon = float(row["latitude_deg"]), float(row["longitude_deg"])
        if not (math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError(f"Invalid coordinates for {code}")
        if code in airports or not row["name"].strip() or not row["ident"].strip():
            raise ValueError(f"Duplicate or incomplete airport: {code}")
        airports[code] = {"code": code, "name": row["name"], "city": row["municipality"] or row["name"],
                          "latitude": lat, "longitude": lon, "region": row["iso_region"],
                          "source_id": row["id"], "source_ident": row["ident"], "type": row["type"]}
    if len(airports) < 2:
        raise ValueError("Airport directory must contain at least two eligible airports")
    return [airports[code] for code in sorted(airports)]


def build_directory(source: Path, destination: Path, *, replace: bool = False) -> dict:
    if destination.exists() and not replace:
        raise ValueError("Directory already exists; use a new output or explicitly --replace after review")
    raw = source.read_bytes()
    airports = parse_airports(raw)
    payload = {"schema_version": 1, "source": "OurAirports", "source_url": SOURCE_URL,
               "terms_url": TERMS_URL, "license": "Public domain", "source_sha256": hashlib.sha256(raw).hexdigest(),
               "retrieved_at": datetime.now(timezone.utc).isoformat(),
               "selection": "IN; scheduled_service=yes; small/medium/large airport; three-letter IATA",
               "route_definition": "Directed candidate pairs; not a timetable or proof of nonstop service", "airports": airports}
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".tmp")
    try:
        temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)
    return payload


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path, default=Path("configs/domestic-airports.json"))
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    payload = build_directory(args.input, args.output, replace=args.replace)
    count = len(payload["airports"])
    print(f"Preserved {count} airports and {count*(count-1)} directed candidate pairs at {args.output}")
