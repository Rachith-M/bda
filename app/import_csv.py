"""Import externally obtained, provenance-labeled fare observations."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

from pydantic import ValidationError

from app.config import db_path
from app.models import FlightObservation
from app.store import ObservationStore


def load_csv(path: Path, *, source_id: str, parser_version: str, is_demo: bool) -> list[FlightObservation]:
    records: list[FlightObservation] = []
    with path.open(newline="", encoding="utf-8-sig") as input_file:
        reader = csv.DictReader(input_file)
        if not reader.fieldnames:
            raise ValueError("CSV has no header")
        required = {"observed_at", "origin", "destination", "departure_date", "horizon_days", "airline", "status", "total_fare"}
        missing = required - set(reader.fieldnames)
        if missing:
            raise ValueError(f"CSV missing columns: {', '.join(sorted(missing))}")
        for line_number, row in enumerate(reader, start=2):
            if any(key is None for key in row):
                raise ValueError(f"line {line_number}: more values than header columns")
            values = {key: value for key, value in row.items() if value not in (None, "")}
            values.update({
                "source_id": source_id,
                "parser_version": parser_version,
                "is_demo": is_demo,
                "raw_payload": json.dumps(row, ensure_ascii=False),
            })
            try:
                records.append(FlightObservation.model_validate(values))
            except ValidationError as exc:
                raise ValueError(f"line {line_number}: {exc.errors()[0]['msg']}") from exc
    return records


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument("--source-id", required=True, help="Stable name of the data provider")
    parser.add_argument("--parser-version", default="csv-1")
    parser.add_argument("--mode", choices=("live", "demo"), required=True)
    args = parser.parse_args()
    records = load_csv(args.path, source_id=args.source_id, parser_version=args.parser_version, is_demo=args.mode == "demo")
    inserted = ObservationStore(db_path()).insert_many(records)
    print(f"Validated {len(records)} rows; stored {inserted} new {args.mode} observations from {args.source_id}.")


if __name__ == "__main__":
    main()
