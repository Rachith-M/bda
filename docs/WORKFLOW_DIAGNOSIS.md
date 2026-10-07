# GitHub workflow investigation — 5 October 2026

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
