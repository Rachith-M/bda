# GitHub workflow investigation â€” 5 October 2026

## Follow-up: 7 November 2026

The scheduled [7 November run](https://github.com/Rachith-M/bda/actions/runs/42363836816)
successfully installed, restored, collected, exported and committed its archive:
357 observations, 13/25 cells with LIVE quotes and zero source/parser failures.
The [6 November run](https://github.com/Rachith-M/bda/actions/runs/42207591255)
saved 752 observations with 22/25 LIVE cells, also with zero source/parser
failures. Both failed only at the complete-grid check. Weekly analytics passed
on 1 November. This is not a consequence of the local workspace cleanup.

The earlier recovery fix remains in unmerged draft PR #2. Remote main still
runs without `--retry-missing`, so those changes never affected scheduled runs.

ADR-043 enables one bounded recovery pass and distinguishes operational success
from complete research coverage. `app.archive check` remains strict by default.
The workflow explicitly opts into `--allow-missing`: a preserved, attempted grid
with some live fares and only MISSING/SOLD_OUT gaps emits a warning and a PARTIAL
summary. Any source/access/parser/validation problem, unattempted cell, total
absence of live fares, export failure or Git save failure still fails. No fare
is invented and the report never certifies partial coverage as complete.

The Indian observation day is pinned and validated before network requests.
The archive date is explicit; archival runs after a collector error, with a
private artifact fallback if committing the dated file fails. Wider domestic
discovery is a manual opt-in, not part of the default schedule. Collection and
analytics push triggers are main-only. Pull requests run backend and frontend
regression workflows; no live collection is triggered during verification.

Local validation: 87 isolated backend tests pass, including strict/partial
coverage, total outage, source failures, invalid records, unattempted cells,
date guards and bounded recovery. Hosted CI must pass on the published branch;
the scheduled behavior changes only after merge into main.

The publication also preserves the locally acquired 29 October reverse-route
data. Its 1,694 records are combined with the private repository's 833 existing
records for that date, retaining all 2,527 original canonical JSON rows by
observation identity. No duplicate conflict was found and no price was edited.
The two pre-existing runs used separate stores; the local run's 50-search
count is not a global count across both machines. Future runs must restore the
shared archive before budgeting. Local SQLite and local archive bytes remain
unchanged; the append-only combined archive is part of the private PR.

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
  observations saved. DELâ€“CCU T+7 and BLRâ€“HYD T+30 returned MISSING.
- [1 October run](https://github.com/Rachith-M/bda/actions/runs/36848049636):
  21/25 cells with LIVE fares, zero source/parser failures. DELâ€“BOM T+15/T+30,
  DELâ€“BLR T+45 and DELâ€“CCU T+1 returned MISSING.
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
