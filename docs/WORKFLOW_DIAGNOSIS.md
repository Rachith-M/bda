# GitHub workflow investigation — 5 October 2026

## Follow-up: 28 October 2026

Inspected current GitHub Actions jobs through the connected GitHub account:

- [28 October daily run](https://github.com/Rachith-M/bda/actions/runs/40667218653):
  collection, export and push succeeded; 580 observations saved, 15/25 cells
  with LIVE fares, zero source/parser failures. Ten cells returned MISSING.
- [27 October daily run](https://github.com/Rachith-M/bda/actions/runs/40478485006):
  the same final-step failure, 551 observations saved, 17/25 LIVE cells,
  zero source/parser failures. The missing combinations differ from 28 October.
- Daily collection passed on 22-24 October; weekly archive analytics passed
  on 25 October. The recurring failures are incomplete coverage, not Git pushes,
  Python installation, frontend builds or weekly Spark jobs.

The change in ADR-037 adds one bounded recovery pass for MISSING cells after a
60-second cooldown, preserves four-second pacing and every original attempt,
and limits each cell to two attempts per day including restored archives.
Explicit error/restricted/sold-out outcomes are not retried. Any source/parser
failure suppresses the recovery pass. Per-cell outcomes are written to the job
summary before the strict completeness check exits. Incomplete days still fail.
There is no evidence that retries will recover every gap; this requires a future
hosted run after merge. No historical archives or research databases were edited.
All 23 isolated local backend tests pass. PR CI uses Python 3.13 on Linux and
scripted sources; it performs no live collection.

## Follow-up: 9 October 2026

The [8 October daily collection](https://github.com/Rachith-M/bda/actions/runs/37765325326)
succeeded. The [7 October run](https://github.com/Rachith-M/bda/actions/runs/37607037639)
failed only at the grid coverage check: 20/25 cells had live fares, with zero
source/parser failures. DEL-BOM T+30, DEL-BLR T+7, BOM-BLR T+1/T+15 and
BLR-HYD T+15 returned MISSING. Its dated archive was committed successfully.
The [7 October archive analytics run](https://github.com/Rachith-M/bda/actions/runs/37573036283)
also succeeded. These are collection coverage alerts, not frontend build errors.
No collection or workflow retry was triggered, and the strict coverage rule stays
intact. The frontend delivery preserves both newer dated archive commits.

The failure emails are coverage alerts from the daily collection workflow.
Installation, collection, export and pushing the dated archive succeeded.
The final `app.archive check` requires all 25 configured route/horizon cells
to have a LIVE fare and no source/parser failures (ADR-010).

- [5 October run](https://github.com/Rachith-M/bda/actions/runs/37297687038):
  23/25 cells with LIVE fares, zero source/parser failures, 788 canonical
  observations saved. DEL–CCU T+7 and BLR–HYD T+30 returned MISSING.
- [1 October run](https://github.com/Rachith-M/bda/actions/runs/36848049636):
  21/25 cells with LIVE fares, zero source/parser failures. DEL–BOM T+15/T+30,
  DEL–BLR T+45 and DEL–CCU T+1 returned MISSING.
- Daily runs on 2, 3 and 4 October passed.
- [4 October archive analytics run](https://github.com/Rachith-M/bda/actions/runs/37196330529)
  passed, as did initial analytics runs on 1 October.

No frontend build is involved in these scheduled workflows. No installation,
authentication, Git push or Spark failure explains these two emails. MISSING
means the adapter returned no usable fare; the logs alone cannot prove whether
the source had no results or returned an intermittently empty response.

The failure correctly preserves the research-quality requirement. This
investigation does not suppress it, convert missing fares to zero, change the
adapter or rewrite dated archives. `collect_full_grid` already skips cells
quoted on the current day when run again. A same-day manual retry can target
the unquoted cells, but no extra collection was triggered during this work.
