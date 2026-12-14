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
# Each source keeps its own directory, so index archives stay single-source.
DIRECTORIES = {SOURCE_ID: Path("data/live-archive"), "serpapi-google-flights": Path("data/live-archive-serpapi")}
ERROR_STATES = {
    ObservationStatus.SOURCE_UNAVAILABLE,
    ObservationStatus.ACCESS_RESTRICTED,
    ObservationStatus.PARSER_ERROR,
}


def archive_path(directory: Path, observed_date: date) -> Path:
    return directory / f"{observed_date.isoformat()}.jsonl.gz"


def load_archive(path: Path, source_id: str = SOURCE_ID) -> list[FlightObservation]:
    observed_date = date.fromisoformat(path.name.removesuffix(".jsonl.gz"))
    records: list[FlightObservation] = []
    with gzip.open(path, "rt", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, 1):
            try:
                item = FlightObservation.model_validate_json(line)
            except Exception as exc:
                raise ValueError(f"{path}:{line_number}: invalid observation") from exc
            if item.observed_at.date() != observed_date or item.source_id != source_id or item.is_demo:
                raise ValueError(f"{path}:{line_number}: wrong date, source, or data mode")
            records.append(item)
    if not records:
        raise ValueError(f"{path}: empty archive")
    return records


def export_day(store: ObservationStore, directory: Path, observed_date: date, source_id: str = SOURCE_ID) -> Path:
    records = [
        item for item in store.list_observations()
        if item.observed_at.date() == observed_date
        and item.source_id == source_id and not item.is_demo
    ]
    if not records:
        raise ValueError(f"No {source_id} observations for {observed_date}")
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


def collection_health(records: list[FlightObservation]) -> str:
    """Distinguish preserved quote gaps from a failed collection pipeline."""
    expected = {(f"{r['origin']}-{r['destination']}", h) for r in ROUTES for h in HORIZONS}
    outcomes: dict[tuple[str, int], set[ObservationStatus]] = {cell: set() for cell in expected}
    for item in records:
        cell = (f"{item.origin}-{item.destination}", item.horizon_days)
        if cell in outcomes:
            outcomes[cell].add(item.status)
    accepted = {ObservationStatus.LIVE, ObservationStatus.MISSING, ObservationStatus.SOLD_OUT}
    if (not expected or any(not states or not states.issubset(accepted) for states in outcomes.values())
            or not any(ObservationStatus.LIVE in states for states in outcomes.values())):
        return "failed"
    return "complete" if all(ObservationStatus.LIVE in states for states in outcomes.values()) else "partial"


def grid_report(records: list[FlightObservation], observed_date: date) -> str:
    expected, quoted, failed = grid_summary(records)
    lines = [f"## Airfare collection: {observed_date}", "",
             f"{quoted}/{expected} cells with live fares; {failed} source/parser failures.", "",
             f"Collection health: **{collection_health(records).upper()}**. Missing fares remain unavailable.", "",
             "| Route | Horizon | Recorded outcomes |", "| --- | --- | --- |"]
    for route in ROUTES:
        code = f"{route['origin']}-{route['destination']}"
        for horizon in HORIZONS:
            statuses = sorted({item.status.value for item in records
                if f"{item.origin}-{item.destination}" == code and item.horizon_days == horizon})
            lines.append(f"| {code} | T+{horizon} | {', '.join(statuses) or 'NOT_ATTEMPTED'} |")
    lines.extend(["", "Original attempts are retained. Missing fares are never zero. The default strict check requires complete coverage.", ""])
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("export", "import", "check"))
    parser.add_argument("--source", choices=tuple(DIRECTORIES), default=SOURCE_ID)
    parser.add_argument("--directory", type=Path, default=None, help="Defaults to the source's own directory")
    parser.add_argument("--db", type=Path, default=None)
    parser.add_argument("--date", type=date.fromisoformat, default=None)
    parser.add_argument("--summary-file", type=Path, default=None, help="Append the check report to a GitHub Actions step summary")
    parser.add_argument("--allow-missing", action="store_true", help="With check, warn on archived MISSING/SOLD_OUT gaps; source errors, unattempted cells and zero live coverage still fail")
    args = parser.parse_args()
    if args.allow_missing and args.command != "check":
        parser.error("--allow-missing requires check")
    if args.command == "check" and args.source != SOURCE_ID:
        parser.error("check covers the index source's full grid only")
    args.directory = args.directory or DIRECTORIES[args.source]
    store = ObservationStore(args.db or db_path())

    if args.command == "import":
        paths = sorted(args.directory.glob("????-??-??.jsonl.gz"))
        if not paths:
            raise SystemExit(f"No dated archives in {args.directory}")
        inserted = 0
        for path in paths:
            inserted += store.insert_many(load_archive(path, args.source))
        print(f"Read {len(paths)} archives; inserted {inserted} new observations.")
        return

    observed_date = args.date or datetime.now(ZoneInfo("Asia/Kolkata")).date()
    path = archive_path(args.directory, observed_date)
    if args.command == "export":
        path = export_day(store, args.directory, observed_date, args.source)
        print(f"Wrote {path}")
        return

    records = load_archive(path)
    report = grid_report(records, observed_date)
    print(report)
    if args.summary_file is not None:
        with args.summary_file.open("a", encoding="utf-8") as summary:
            summary.write(report)
    expected, quoted, failed = grid_summary(records)
    print(f"{observed_date}: {quoted}/{expected} cells with live fares; {failed} source/parser failures.")
    health = collection_health(records)
    if args.allow_missing and health == "partial":
        print(f"::warning title=Partial airfare coverage::{quoted}/{expected} cells have live fares. All cells were attempted and archived; MISSING/SOLD_OUT gaps remain unavailable. No complete-grid result is certified.")
    elif health == "failed" or quoted != expected or failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
