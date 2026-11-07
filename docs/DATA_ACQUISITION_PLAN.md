# Domestic data acquisition plan

Execution status: the first ten-cell pilot and its forty-cell horizon extension
completed successfully on 29 October 2026. See
[the verified run report](ACQUISITION_RUN_2026-10-29.md). Today's daily search
budget is exhausted. Later expansion stages below remain pending.

## Objective and first execution

Acquire genuine, timestamped observations before enlarging the collection
schedule. The first batch is the five configured research corridors in both
directions, at T+7 only: ten application searches, departing 5 November 2026
when executed on 29 October. Each is one adult, one way, nonstop economy in INR.
This is a collector pilot, not complete national market coverage.

| Corridor | Separate directed searches |
| --- | --- |
| Delhi / Mumbai | BOM-DEL, DEL-BOM |
| Delhi / Bengaluru | BLR-DEL, DEL-BLR |
| Mumbai / Bengaluru | BLR-BOM, BOM-BLR |
| Delhi / Kolkata | CCU-DEL, DEL-CCU |
| Bengaluru / Hyderabad | HYD-BLR, BLR-HYD |

## Execution sequence

1. Check the installed adapter, current source access instructions, Indian date,
   active collectors and existing application-search usage. Metadata checks make
   no fare requests. A robots check alone does not establish permission for a
   sustained campaign; the experimental source assessment remains limited.
2. Back up the live SQLite store with SQLite's backup API. Restore all locally
   preserved canonical archives idempotently before calculating daily usage.
   Record the original observation IDs so preservation can be verified later.
3. Generate a dated, focused JSON plan through `app.domestic_plan`, with the
   ten explicit directions and horizon 7. Validate its source, directory checksum,
   departure dates, supported airport codes, uniqueness and request count.
4. Run `app.domestic_collect` sequentially against the live store. Keep its
   four-second pacing and shared 50-application-search daily ceiling. No same-day
   cell is retried. Stop after two consecutive source/parser failures or an
   Indian date boundary. Do not bypass access challenges or source restrictions.
   The underlying library has its own bounded transport retries; ten application
   searches is not a promise of exactly ten HTTP requests.
5. Preserve outcomes in canonical records and a dated gzip archive. Validate
   positive LIVE INR fares, route/date/horizon consistency, parser provenance,
   unique observation identities, archive round-trip, and retention of every
   pre-existing observation. Never substitute zero or historical prices.
6. Query the running API for each planned direction and T+7. Confirm actual
   prices or explicit no-quote outcomes, snapshot date and live data mode. Verify
   the fixed research index still excludes the five reverse routes. Record
   per-cell counts, statuses, timing, budget usage and errors in a local report.

MISSING/SOLD_OUT completes a discovery attempt without asserting no service.
Unattempted cells and source/parser/validation failures make the plan incomplete;
preserve the evidence and resolve the cause before another collection batch.

## Expansion gates

- After a usable first batch, fill the remaining four horizons for these ten
  directions within daily limits. Keep every horizon separate. Do not launch
  the full pilot grid plus discovery concurrently or exceed the shared budget.
- Build a dated service graph from permitted, current airline/airport/regulator
  schedule data. Keep confirmed nonstop connections separate from unverified
  candidate pairs; absent evidence is not a fabricated absence of service.
- Expand in reviewed groups using reverse-first, focused or balanced discovery.
  Track attempted cells, quoted cells, outcome rates, latency and quote age.
  Select refresh priority using verified service, collection age and research
  coverage, without claiming a traffic-weighted sample before weights exist.
- Before sustained national acquisition, finish the source-access assessment
  and assess an authorized structured fare feed's coverage, quotas and costs.
  The present application budget cannot deliver a same-day national census.
- Only enable the updated hosted workflow after the local pilot is reviewed and
  the code/workflow is merged. Historical observations and the existing fixed
  five-route index basket remain preserved; expanding index weights is separate.

## Artifacts

The executable plan, online SQLite backup, source-check evidence, baseline IDs,
run log and result report are stored under a unique ignored `.run/acquisition-*`
directory. Canonical observations remain in `data/live-observations.sqlite3`
and `data/live-archive/YYYY-MM-DD.jsonl.gz`. No raw Google response is retained.
