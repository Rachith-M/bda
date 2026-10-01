# Decisions

## ADR-001 — Common observation model

Every adapter produces `FlightObservation`; source fields stop at the adapter boundary.

## ADR-002 — Raw provenance

Store a raw payload when permitted, a parser version, and whether a record is demo data.

## ADR-003 — Missing is not zero

Use explicit states and nullable prices.

## ADR-004 — Separate horizons

Calculate T+1, T+7, T+15, T+30, and T+45 independently.

## ADR-005 — Portable first slice

Use SQLite locally and a deterministic demo adapter so the whole pipeline can run before live-source access is selected. Keep the storage interface simple enough to migrate to PostgreSQL.

## ADR-006 — Initial index

Display the median payable fare per route/horizon/day. Compute each route index as a geometric mean of matched source, airline, cabin, and fare-family price relatives against the route's first observed day. Combine available routes with declared equal weights. This is a prototype choice, not a claim to reproduce MoSPI's CPI method.

## ADR-007 — Custom dashboard

Use React, TypeScript, and custom CSS. Charts and route graphics must show the active filters and data mode.

## ADR-008 — Carrier visibility

Keep carrier code in each observation and expose the observed carrier set for each route and horizon. Allow a carrier-specific dashboard view using the same index calculation after filtering to that carrier. Label the default as all observed carriers, since one metasearch source cannot establish exhaustive airline coverage.

## ADR-009 — Historical reference snapshots

Store third-party historical snapshots in a separate reference database when their
collection timestamp, fare definition, or sampling design is insufficient for the
daily index. Preserve the source file hash and original rows; record rejected rows
with reasons. Do not invent an observation time to force date-only data into
`FlightObservation`. Importing a snapshot does not create a longitudinal series.

## ADR-010 — Hosted daily archive

Use a scheduled private GitHub Actions workflow for the small research grid so
collection does not depend on a personal computer being powered on. Commit one
compressed canonical observation archive per date to the private repository,
and restore it idempotently into local SQLite. Keep archived records separate
from the 2022 historical reference snapshot. Alert on missing cells or source
and parser failures rather than silently declaring a day complete.

## ADR-011 — Official historical airfare benchmark

Show MoSPI's All India Combined airfare item CPI as an external monthly benchmark, not as prior values or the baseline of the project's daily research index. Preserve the official API response, its source URL, item identity, and 2012 base year. Do not fill unpublished months or connect a future 2024-base series to the 2012-base series without an explicit linking method. Route, airline, and booking-horizon filters apply only to the research index.

## ADR-012 — Spark batch analytics over preserved archives

Use PySpark as an optional, reproducible batch analytics layer over the private dated canonical archives. Validate archive records before reading them with an explicit Spark schema. Produce partitioned Parquet observations, daily fare summaries, and collection-status summaries without changing source archives or the production index method. Refuse to overwrite a prior analytics output directory.

## ADR-013 — Collection recency in the dashboard

Report the latest collection attempt separately from the latest computable index date. If a newer attempt yields no comparable index point, keep the last measured index visible and show the failed attempt and statuses explicitly.

