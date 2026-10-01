# Architecture

The pipeline is source adapter → raw observation → canonical `FlightObservation` → validation → deduplication → store → matched representative fares → route indices → aggregate index → API/dashboard.

Source adapters implement one interface and never expose source-specific fields to the index module. The prototype uses a deterministic demo adapter. Live airline and OTA adapters will live under `app/scrapers/airlines/` and `app/scrapers/otas/`.

The prototype stores observations in SQLite for a portable local demo. PostgreSQL is the intended multi-user store; historical exports may use Parquet and DuckDB when volume warrants it. The UI is a custom React/TypeScript application, with Python/FastAPI serving data.

Third-party historical reference snapshots with insufficient timestamp precision
are kept in `data/historical-reference.sqlite3`, outside the canonical index store.
The source file and unmodified row payloads are retained locally for audit.

For unattended collection, a private GitHub Actions runner creates a temporary
SQLite store, runs the existing Google Flights adapter, and exports dated gzip
JSON Lines files containing canonical observations. The private repository is
the durable archive. `app.archive import` restores those observations into a
local SQLite store without changing the index pipeline.
The hosted runner restores committed archives into its temporary store before
collecting, so a same-day rerun keeps existing observations and skips route and
horizon cells that already have a live quote.
The daily archive check requires at least one live quote in each configured
route and booking-horizon cell and reports explicit source/parser failures.

The index calculation is independent of collection. A source outage cannot turn a missing price into a zero-priced ticket. Every displayed index must expose its reference date, coverage, and data mode.

The official MoSPI airfare CPI benchmark is a separate read-only data path: a preserved item-index API response in `data/mospi-airfare-cpi-2012.json` is validated by `app.benchmark`, served by `/api/benchmark/mospi-airfare`, and charted independently. It never enters `FlightObservation`, the SQLite observation store, or the research index calculation.

`app.spark_analytics` reads validated, dated canonical archives as a separate batch path. It writes partitioned observation Parquet plus daily median-fare and status-count Parquet datasets. Those files are derived research output; the archives remain the durable source, and the daily index continues to use the documented matched-cell method. Spark does not infer missing prices or merge booking horizons.
The private repository's weekly Linux Actions job runs this batch and uploads the derived Parquet datasets as a short-lived artifact. It does not publish source archives or alter the collector's schedule.

`configs/routes.yaml` controls the initial route and horizon sample. `python -m app.collect` runs one demo batch for those combinations; `python -m app.seed_demo` creates a labeled historical demonstration series.

