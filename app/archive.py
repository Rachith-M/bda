"""Export and restore dated canonical observations for hosted collection."""

from __future__ import annotations

import argparse
import gzip
import json
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from app.config import HORIZONS, ROUTES, db_path
from app.models import FlightObservation, ObservationStatus
from app.store import ObservationStore


SOURCE_ID = "google-flights"
ERROR_STATES = {
    ObservationStatus.SOURCE_UNAVAILABLE,
    ObservationStatus.ACCESS_RESTRICTED,
    ObservationStatus.PARSER_ERROR,
}


def archive_path(directory: Path, observed_date: date) -> Path:
    return directory / f"{observed_date.isoformat()}.jsonl.gz"


def load_archive(path: Path) -> list[FlightObservation]:
    observed_date = date.fromisoformat(path.name.removesuffix(".jsonl.gz"))
    records: list[FlightObservation] = []
    with gzip.open(path, "rt", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, 1):
            try:
                item = FlightObservation.model_validate_json(line)
            except Exception as exc:
                raise ValueError(f"{path}:{line_number}: invalid observation") from exc
            if item.observed_at.date() != observed_date or item.source_id != SOURCE_ID or item.is_demo:
                raise ValueError(f"{path}:{line_number}: wrong date, source, or data mode")
            records.append(item)
    if not records:
        raise ValueError(f"{path}: empty archive")
    return records


def export_day(store: ObservationStore, directory: Path, observed_date: date) -> Path:
    records = [
        item for item in store.list_observations()
        if item.observed_at.date() == observed_date
        and item.source_id == SOURCE_ID and not item.is_demo
    ]
    if not records:
        raise ValueError(f"No {SOURCE_ID} observations for {observed_date}")
    records.sort(key=ObservationStore.observation_id)
    directory.mkdir(parents=True, exist_ok=True)
    destination = archive_path(directory, observed_date)
    temporary = destination.with_name(destination.name + ".tmp")
    try:
        with temporary.open("wb") as raw:
            with gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed:
                for item in records:
                    compressed.write(item.model_dump_json().encode("utf-8") + b"\n")
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)
    return destination


def grid_summary(records: list[FlightObservation]) -> tuple[int, int, int]:
    expected = {(f"{route['origin']}-{route['destination']}", horizon)
                for route in ROUTES for horizon in HORIZONS}
    quoted = {(f"{item.origin}-{item.destination}", item.horizon_days)
              for item in records if item.status == ObservationStatus.LIVE}
    failed = {(f"{item.origin}-{item.destination}", item.horizon_days)
              for item in records if item.status in ERROR_STATES}
    return len(expected), len(quoted & expected), len(failed & expected)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("export", "import", "check"))
    parser.add_argument("--directory", type=Path, default=Path("data/live-archive"))
    parser.add_argument("--db", type=Path, default=None)
    parser.add_argument("--date", type=date.fromisoformat, default=None)
    args = parser.parse_args()
    store = ObservationStore(args.db or db_path())

    if args.command == "import":
        paths = sorted(args.directory.glob("????-??-??.jsonl.gz"))
        if not paths:
            raise SystemExit(f"No dated archives in {args.directory}")
        inserted = 0
        for path in paths:
            inserted += store.insert_many(load_archive(path))
        print(f"Read {len(paths)} archives; inserted {inserted} new observations.")
        return

    observed_date = args.date or datetime.now(ZoneInfo("Asia/Kolkata")).date()
    path = archive_path(args.directory, observed_date)
    if args.command == "export":
        path = export_day(store, args.directory, observed_date)
        print(f"Wrote {path}")
        return

    expected, quoted, failed = grid_summary(load_archive(path))
    print(f"{observed_date}: {quoted}/{expected} cells with live fares; {failed} source/parser failures.")
    if quoted != expected or failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
