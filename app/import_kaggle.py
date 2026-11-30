"""Convert the Kaggle 'Flight Price Prediction' CSV (Clean_Dataset.csv) into the
CSV layout that app/import_csv.py expects.

Kaggle rows have no calendar dates, only days_left. You must state the date the
data should be treated as observed on (--observed-date); departure_date is
observed_date + days_left. Review that assumption before using it as evidence.

Example:
  python -m app.import_kaggle data/Clean_Dataset.csv data/kaggle_canonical.csv --observed-date 2022-02-11
  python -m app.import_csv data/kaggle_canonical.csv --source-id kaggle-flight-price --mode demo
"""

from __future__ import annotations

import argparse
import csv
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

IATA = {
    "Delhi": "DEL", "Mumbai": "BOM", "Bangalore": "BLR", "Bengaluru": "BLR",
    "Kolkata": "CCU", "Hyderabad": "HYD", "Chennai": "MAA",
}
OUT_COLUMNS = [
    "observed_at", "origin", "destination", "departure_date", "horizon_days",
    "airline", "flight_number", "cabin", "currency", "status", "total_fare",
]
IST = timezone(timedelta(hours=5, minutes=30))


def convert(src: Path, dst: Path, observed: date, horizons: set[int] | None, all_rows: bool) -> tuple[int, int]:
    observed_at = datetime(observed.year, observed.month, observed.day, tzinfo=IST).isoformat()
    kept = skipped = 0
    with src.open(newline="", encoding="utf-8-sig") as fin, dst.open("w", newline="", encoding="utf-8") as fout:
        reader = csv.DictReader(fin)
        needed = {"airline", "flight", "source_city", "destination_city", "stops", "class", "days_left", "price"}
        missing = needed - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Input CSV missing columns: {', '.join(sorted(missing))}")
        writer = csv.DictWriter(fout, fieldnames=OUT_COLUMNS)
        writer.writeheader()
        for row in reader:
            origin = IATA.get(row["source_city"].strip())
            dest = IATA.get(row["destination_city"].strip())
            try:
                days = int(float(row["days_left"]))
                fare = int(round(float(row["price"])))
            except ValueError:
                origin = None
            ok = origin and dest and origin != dest and fare > 0
            if ok and not all_rows:
                ok = row["class"].strip().lower() == "economy" and row["stops"].strip().lower() == "zero"
            if ok and horizons is not None:
                ok = days in horizons
            if not ok:
                skipped += 1
                continue
            writer.writerow({
                "observed_at": observed_at, "origin": origin, "destination": dest,
                "departure_date": (observed + timedelta(days=days)).isoformat(),
                "horizon_days": days, "airline": row["airline"].replace("_", " ").strip(),
                "flight_number": row["flight"].strip(), "cabin": row["class"].strip().upper(),
                "currency": "INR", "status": "LIVE", "total_fare": fare,
            })
            kept += 1
    return kept, skipped


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--observed-date", required=True, type=date.fromisoformat, help="YYYY-MM-DD assumed observation date")
    parser.add_argument("--horizons", help="Comma list of days_left to keep; default uses HORIZONS from app.config")
    parser.add_argument("--all-rows", action="store_true", help="Keep non-economy and one-stop rows too")
    args = parser.parse_args()
    if args.horizons:
        horizons = {int(x) for x in args.horizons.split(",")}
    else:
        try:
            from app.config import HORIZONS
            horizons = set(HORIZONS)
        except ImportError:
            horizons = None
    kept, skipped = convert(args.input, args.output, args.observed_date, horizons, args.all_rows)
    print(f"Wrote {kept} rows to {args.output}; skipped {skipped}.")


if __name__ == "__main__":
    main()
