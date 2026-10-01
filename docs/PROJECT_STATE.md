# Project state

## Current phase

Operational five-route collection pilot with a two-day live index and optional batch analytics.

## Completed

- Project architecture and data rules documented.
- Canonical observation, demo adapter, local store, index, API, and custom dashboard created.
- CSV importer added for validated external observations.
- Optional AeronPay adapter and parser mapping added; credentials are unavailable.
- Optional Google Flights web adapter added. A 29 September 2026 pilot stored 56 DEL–BOM T+7 observations in `data/live-observations.sqlite3` with parser version `google-flights-2`. The first parser sample is preserved separately in `data/live-probe-parser1.sqlite3` after correcting the library's `_6E` enum name to carrier code `6E`.
- Full-grid collection now covers all five routes and five booking horizons. The 29 September 2026 live database contains 842 valid Google Flights search observations across all 25 cells; no cells were missing or unavailable in that run.
- A separate 2022 historical reference snapshot was obtained from the publisher's Aertrip CSV. `data/historical-reference.sqlite3` contains 2,906 valid fares and one preserved rejected row; the publisher states only a 5 February 2022 collection date. It is excluded from the live index.
- The private daily collector is active in `Rachith-M/bda`. Its first hosted run on 29 September 2026 succeeded: it restored all 842 archived observations, skipped the 25 already covered cells, and reported 25/25 live-fare cells with zero source/parser failures. The 29 September pilot is committed as `data/live-archive/2026-09-29.jsonl.gz` (8,748 bytes). A scheduled run that fetches new fares from GitHub's network has not happened yet.
- The dashboard API and interface now expose observed airline codes per route and an airline selector. The 29 September sample includes carrier codes 6E, AI, IX, QP, SG, and S5 across the configured routes.
- The trajectory panel now displays a visible, labeled reference line and the observed date when a live series has only one day. It becomes a measured trajectory after a second day's collection.
- The archive check requires at least one live fare in every configured route and horizon cell; a missing quote no longer counts as complete coverage.
- The frontend launcher now resolves `npm.cmd` from `PATH` and uses the current system Node installation (v26.10.0 in this shell).
- An independently labeled historical chart displays 141 monthly MoSPI All India Combined airfare item CPI records from January 2014 through December 2025 (2012=100). The preserved official API response is served separately from the live research index, with 1Y, 5Y, and full-history views. Three months absent from the response remain gaps.
- Temurin OpenJDK 25.0.4.1 LTS was installed under the user's `Tools/Java` directory. The user-level `JAVA_HOME` points to it, and the Windows PowerShell all-hosts profile places its `bin` first so `java` resolves to Java 25 in new PowerShell sessions.
- An optional PySpark 4.2 batch job now validates dated canonical archives and writes partitioned observation, daily median-fare, and status-count Parquet datasets without altering archives. The dashboard now distinguishes the latest collection attempt from the latest computable index date and displays failures that follow the last priced day.
- The private hosted collector committed a 30 September 2026 archive. It has been imported into the local live store, adding 839 observations; its archive check reports live fares in all 25 configured cells and no source/parser failures. The local store now contains two observed dates.
- The local all-route T+7 matched index is 100.0 on 29 September and 108.5 on 30 September, with 5/5 configured routes represented on both days. This is a two-day research signal from one metasearch source, not a nationwide price trend.

## In progress

- Assessing reliability, source access requirements, and India route coverage for the free collector.

## Not started

- A sustained live source access assessment and additional airline/OTA adapters.
- A credentialed live-source network check and coverage assessment.
- Any provider credential or formal source permission, if needed for sustained collection.
- Verified DGCA route weights and external benchmark comparison.
- Long-running collection and a real 30-day observation history. PySpark 4.2 is installed locally, but Windows Parquet writing is blocked by the missing Hadoop `winutils.exe`; the private Linux Actions job has been merged and its first run has not yet been verified.
- A multi-day, India-specific historical quote archive with exact observation timestamps and comparable booking horizons.

## Current prototype scope

Five representative routes, five booking horizons, deterministic demo data, and a clearly labeled research index.

## Known issues

- Demo observations demonstrate the pipeline but do not represent market prices.
- Route weights are equal until a verified weight source is integrated.
- The Google Flights grid is a single-day search sample, and its quotes have not been checked against checkout prices. A time-series index requires collection on later dates.
- The public page can change or restrict automated access; sustained use remains unproven.
- A Google Flights result set may omit flights or carriers. The airline selector shows observed coverage, not every airline operating in India.
- The old Oracle Java 10 launcher remains on the system PATH, but new Windows PowerShell sessions use the Temurin 25 profile setting. Other shells may require their PATH or JAVA_HOME to be refreshed.

## Verification

- Seven foundation, import, index, and adapter checks pass.
- The frontend production build succeeds.
- The local API returns 31 index points from 2,325 labeled demo observations.
- Desktop and mobile dashboard previews were inspected.
- GitHub Actions run `36539188335` completed successfully after restoring the 842-record archive; it checked 25/25 cells with live fares and zero source/parser failures. This run reused same-day observations and did not query the fare source.

