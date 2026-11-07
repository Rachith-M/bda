# Acquisition run: 29 October 2026

## Outcome

Executed the [acquisition plan](DATA_ACQUISITION_PLAN.md) locally with the
existing Google Flights adapter. All **50 unique route/horizon cells** returned
LIVE observations: the five research directions and their five reverse
directions, at T+1, T+7, T+15, T+30 and T+45 separately. Collection timestamps
ran from 23:23:39 to 23:29:37 IST. This is ten directed pairs, not national
coverage or a claim that every airline/offer was returned.

The T+7 pilot returned 341 quotes from ten searches. After it passed, two
sequential extension batches used 25 and 15 searches and returned 1,064 and
289 quotes respectively. Total: **1,694 new canonical fare observations**,
zero source/parser failure records, and the full **50/50 application-search
daily budget used**. No further fare requests were launched that day.

| Booking horizon | Departure date | Directed pairs quoted | Fare observations |
| --- | --- | --- | --- |
| T+1 | 30 October 2026 | 10 | 323 |
| T+7 | 5 November 2026 | 10 | 341 |
| T+15 | 13 November 2026 | 10 | 343 |
| T+30 | 28 November 2026 | 10 | 343 |
| T+45 | 13 December 2026 | 10 | 344 |

The explicit directions were BOM-DEL, DEL-BOM, BLR-DEL, DEL-BLR, BLR-BOM,
BOM-BLR, CCU-DEL, DEL-CCU, HYD-BLR and BLR-HYD. The underlying library may
retry HTTP fetches; 50 application searches is not an exact HTTP request count.

## Preservation and validation

- Before collection, made an online SQLite backup of all 1,681 existing rows.
  Restored eight local dated archives idempotently, adding 4,796 historical
  observations. The store contained 6,477 rows before any new fare request and
  8,171 after collection. No historical archive changed.
- All existing observation IDs remain present. SQLite integrity, unique IDs,
  canonical validation, positive finite LIVE INR fares and archive round-trip
  passed. No synthetic rows, zero placeholders or copied Google response
  payloads were stored.
- The dated canonical archive is `data/live-archive/2026-10-29.jsonl.gz`, with
  1,694 observations matching that day's store rows exactly.
- The original fixed research grid passes its strict check: 25/25 cells have
  live fares and no source/parser failures. National/reverse observations do
  not change its five-route basket, quote/status counts, sources or weighting.
- Read-only API verification checked all 50 cells and all five horizons against
  the stored records. A browser check confirmed both BLR-DEL and DEL-BLR show
  actual quotes, the BLR-DEL T+7 dialog contains 39 underlying observations,
  horizon switching works and the page fits at 390px. Browsing made no fare
  source requests. Desktop/mobile captures are retained locally.
- The 50-test backend suite passed before execution. The installed library
  emitted nonfatal Base64 FutureWarnings under Python 3.15; no failed cells
  resulted. Its future Python compatibility remains a dependency concern.

The store now covers nine observation dates: 29-30 September, 1-6 October and
29 October. No prices were reconstructed for missing dates.

## Local evidence and next work

The unique run directory `.run/acquisition-20261029T232320/` contains the SQLite
backup, baseline IDs, current robots/endpoint evidence, three executable JSON
plans, logs, 10/35/50-cell verification reports, strict grid report and live UI
captures. These files and canonical private archives remain ignored locally.
The source check did not establish permission for a sustained national campaign.

Refresh the dashboard or open Routes > Domestic catalogue > With quotes, with
the desired booking horizon. Existing tabs can retain a pinned snapshot until
refreshed. Other directory pairs remain genuinely uncollected.

Further acquisition must respect a new observation date's restored budget and
the source assessment. The next expansion needs a current permitted nonstop
service graph and a reviewed source/feed plan, as documented in
`DATA_ACQUISITION_PLAN.md`. The hosted workflow changes have not been merged or
activated by this local execution; no unattended job was created.
