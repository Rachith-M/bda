# Airfare Price Index for India

SIH26056 prototype for collecting comparable domestic airfare observations and publishing a daily research index. Demo observations are always labeled. An optional zero-cost Google Flights collector can gather current public search quotes for a small research sample.

## Insights and Query

The **Insights** tab shows festival premiums, how fares rise as departure nears,
weekday and departure-hour effects, airline positions and daily fare spreads. The
**Query** tab runs read-only SQL over every recorded fare; examples are built in.
It uses Spark SQL when PySpark and Java are installed, and SQLite otherwise:

```powershell
.run\runtime-py312\Scripts\python.exe -m pip install "pyspark>=4.2,<4.3"   # plus Java 17 or later
```

Festival dates are in `configs/festivals.yaml`. See ADR-048 in `docs/DECISIONS.md`.

## Live fares now

Put `SERPAPI_API_KEY=...` in the ignored `.env` file, then run:

```powershell
.\refresh-fares.cmd          # every route, 7 days ahead: 5 searches
.\refresh-fares.cmd --full   # every booking window: 25 searches
```

Nothing needs to be run daily. GitHub collects the fares, and `start.cmd` copies them
to this computer each time it opens the site. `.\update-data.ps1` also fetches today's
fares if the hosted job has not, and compares the two sources.
The hosted job needs the repository secret `SERPAPI_API_KEY` (or `SERP_API_KEY`, the name used in `.env`); see ADR-047.

The free plan has 250 searches a month. The hosted job uses up to 235: every route
7 days ahead daily, and the other booking windows on the 1st, 8th, 15th and 22nd
(ADR-050). Each `--full` run costs 25, so use it rarely. These fares
carry the current index series, which starts on 18 December 2026. The earlier
series can still be chosen on the site. See ADR-051 in `docs/DECISIONS.md`.

## Components

**Routes → Guided fare search** accepts “Bengaluru to Delhi” or exact airports,
previews a one-adult/economy/one-way/nonstop INR search and checks saved routes
together. It searches recorded observations, with exact dates, timestamps,
condition warnings, failure states and CSV export. Research settings include
the separately verified MoSPI T+21 domestic recommendation. Downloaded baskets
can collect new observations through the existing authorized AeronPay adapter
using `python -m app.search airfare-collection-plan.json` after credentials and
provider access are configured. No browser action launches a web scraper.
See [route search strategy, source assessments and run instructions](docs/ROUTE_SEARCH_STRATEGY.md).

To view existing live data, double-click `start.cmd`. It starts the data service
and the website in two minimised windows, reuses either if it is already running,
and opens the dashboard. Close those windows to stop it. Or use two terminals:

```powershell
.\run-api.cmd
# Second terminal:
.\frontend\run.cmd
```

Open `http://127.0.0.1:5173/?network=domestic#routes`. The launchers use the
existing live store and compiled dashboard. Node development dependencies are
restored only for rebuilding or `frontend\run.cmd dev`. The working Python
environment is `.run/runtime-py312`; the obsolete environments were removed.
See [workspace size and cleanup](docs/WORKSPACE_SIZE.md) for the 1.12 GiB to
61 MiB reduction and repeatable maintenance commands. Use disposable databases
for demo seeding and automated tests.

Routes now includes a **Domestic catalogue**: a pinned directory of 116 eligible
Indian airports and 13,340 directed candidate pairs, including both directions.
It supports exact/city searches, From/To, budget and carrier filters, saved
pairs, comparison, server paging and full filtered CSV export. Candidate pairs
are not verified nonstop services; prices appear only where observations exist.
The original five-route index basket remains separate. See
[domestic expansion and search strategies](docs/DOMESTIC_EXPANSION.md) for source
provenance, bounded collection commands and remaining nationwide data needs.

- `app/`: Python source contract, validation, SQLite observation store, index calculation, and FastAPI service.
- `frontend/`: custom React and TypeScript dashboard.
- `docs/`: architecture, source, data, and index decisions.
- `configs/`: initial route and source configuration.

## Run locally

The [29 October acquisition run](docs/ACQUISITION_RUN_2026-10-29.md) collected
1,694 real fare observations for ten directed pairs across all five horizons,
including the five reverse directions. Refresh Routes > Domestic catalogue and
choose With quotes to see them in the local live database. The five-route
research index basket remains unchanged. Further national coverage follows the
[staged acquisition plan](docs/DATA_ACQUISITION_PLAN.md).

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
.venv\Scripts\python -m app.seed_demo
.venv\Scripts\python -m uvicorn app.api:app --reload
```

The API is then available at `http://127.0.0.1:8000/docs`.

To append one day's demo collection later, run `.venv\Scripts\python -m app.collect`. This is a one-shot command that can be scheduled daily.

To import legitimately obtained fares, fill the columns in `data/observation-template.csv` and run:

```powershell
.venv\Scripts\python -m app.import_csv path\to\fares.csv --source-id your-source --mode live
```

The importer validates the whole file before inserting rows. A quote must include a time-zone-aware `observed_at`, a matching departure date and horizon, and a positive total fare when its status is `LIVE`.

An optional [AeronPay flight-search](https://developers.aeronpay.in/reference/search-flight) adapter is available for authorized access. Set `AERONPAY_CLIENT_ID` and `AERONPAY_CLIENT_SECRET` in your environment, then start with one small request:

```powershell
.venv\Scripts\python -m app.collect --source aeronpay --route DEL-BOM --horizon 7
```

The adapter has been checked against the documented response shape, but no live request has been made without credentials. The provider's availability, coverage, quota, and terms must be confirmed before scheduling collection.

### Free web collection pilot

The `google-flights` adapter uses the open source [`flights` Python package](https://github.com/punitarani/fli) to read public Google Flights search results. It requires no fare API key or paid plan. Install the optional dependency and collect one route and booking horizon:

```powershell
.venv\Scripts\python -m pip install -e ".[scrape]"
$env:AIRFARE_DB_PATH = "data/live-observations.sqlite3"
.venv\Scripts\python -m app.collect --source google-flights --route DEL-BOM --horizon 7
.venv\Scripts\python -m uvicorn app.api:app --reload
```

Start the frontend as usual to view the live research database. The `AIRFARE_DB_PATH` setting must be present in the API terminal too. A pilot on 29 September 2026 collected 56 DEL–BOM nonstop economy observations for departure on 6 October 2026. This is a search result sample, not a verified booking price. Google Flights exposes a displayed total here but does not provide a reliable base fare and tax split or fare-family label, so those components are left unknown. The first collected day establishes an index base of 100; daily changes appear only after later collection runs. Keep the route, horizon, passenger, cabin, and source settings consistent across days.

The dashboard lists the airline codes observed on each route and lets you filter the fare and index by airline. "All observed airlines" pools the carriers returned by the selected search source; it is not a guarantee that every airline or flight was captured.

The dashboard also includes a separate historical MoSPI airfare CPI panel. It shows 141 official monthly item-index observations from January 2014 to December 2025, on the 2012=100 base, with 1Y, 5Y, and full-history views. It is not prior history of this project's daily index and does not respond to route, airline, or booking-window filters. Its preserved API response can be refreshed with `.venv\Scripts\python -m app.fetch_mospi`; see [historical data notes](docs/HISTORICAL_DATA.md).

Temurin OpenJDK 25 LTS is installed at `C:\Users\RACHITH\Tools\Java\jdk-25.0.4.1+1`. A new Windows PowerShell window sets `JAVA_HOME` to this JDK and places it before the older Oracle Java launcher. Run `java -version` in a new PowerShell window to confirm Java 25.

### Batch analytics with PySpark

PySpark 4.2 is an optional analytics layer over the preserved daily archives. After downloading the private archive files to `data/live-archive`, run:

```powershell
.venv\Scripts\python -m pip install -e ".[analytics]"
.venv\Scripts\python -m app.spark_analytics --output-dir data/spark-analytics
```

The job validates each canonical archive and writes `observations/` (partitioned by observation date and booking horizon), `daily_fares/` (quote, source, and airline counts with median INR fare), and `status_counts/` Parquet datasets. It refuses to overwrite an existing output directory; choose a new `--output-dir` for a later run. The output is derived analysis and is excluded from version control. It does not fill missed collection days or replace the dashboard's matched-cell index calculation.

On Windows, Spark Parquet writing also requires a compatible Hadoop `winutils.exe`. The [archive analytics workflow](.github/workflows/archive-analytics.yml) runs the same job on Linux each Sunday and can be started manually from GitHub Actions. It uploads a 14-day Parquet artifact; dated source archives remain in the private repository.

To collect the complete configured set of five routes × five booking horizons on a day, run:

```powershell
$env:AIRFARE_DB_PATH = "data/live-observations.sqlite3"
.venv\Scripts\python -m app.collect --source google-flights --all
```

This mode skips cells already quoted that day, waits four seconds between searches, reports each cell, and stops after two consecutive source or parser failures. On 29 September 2026 it completed all 25 cells, yielding 842 valid fare observations including the earlier 56-quote pilot. Run the same command on future days to build a genuine history; earlier observation dates cannot be recreated by searching today.

The package depends on Google's public page format and can break or receive an access challenge. Keep the daily request count and failures visible; review Google's terms and access requirements before using the collector beyond a research pilot. The data is stored locally and is separate from `airfare.sqlite3`, which contains the demo history.

The frontend launcher uses the `npm.cmd` available on `PATH`. This machine currently resolves Node v26.10.0. Run:

```powershell
.\frontend\run.ps1 install
.\frontend\run.ps1 dev
```

Open `http://localhost:5173`. The dashboard reads the API at `http://127.0.0.1:8000` by default. Set `VITE_API_BASE_URL` to change that address.

## Collect daily without keeping your PC on

The [daily GitHub Actions workflow](.github/workflows/daily-fares.yml) can run the
25 configured searches at **08:47 IST** on a GitHub-hosted Linux runner. It writes
one compressed, dated canonical observation archive to the repository, which is public since 17 December 2026 (ADR-049).
Your PC can be off; the hosted runner and repository hold the new daily data.
The workflow runs only in `Rachith-M/bda`, never in a fork.
Hosted collection enables `--retry-missing`: after a 60-second cooldown it
retries only empty MISSING cells once, retaining four-second pacing and a
two-attempt per-cell/day budget across restored reruns (at most 50 application
searches for the configured grid). Explicit source/access/parser/sold-out
outcomes are not retried; a source/parser error suppresses the recovery pass.
Original outcomes remain archived. The Actions summary lists every route/window;
the default strict check still fails incomplete grids. The workflow explicitly
uses `--allow-missing`: fully attempted and archived MISSING/SOLD_OUT gaps become
a PARTIAL warning if live fares exist. Source/access/parser/validation errors,
unattempted cells, zero live coverage and archival/save errors still fail.
Push-triggered collection runs only on main.
It restores committed archives before collecting, so reruns skip cells with
same-day live quotes instead of replacing previously collected observations.

Manual dispatch can opt into up to 25 national discovery searches within the
shared 50-search/day budget; the default schedule keeps the fixed pilot.
These changes take effect after merging the
updated workflow and application into the hosted main branch. No nationwide
fare collection was performed while implementing the catalogue.

The workflow is active in the private `Rachith-M/bda` repository. Its first
[hosted run](https://github.com/Rachith-M/bda/actions/runs/36539188335) on
29 September 2026 restored the pilot archive and reported 25/25 live-fare cells.
That run skipped collection because all cells were already covered for the day.
The first scheduled collection of new fares will establish whether the source
works reliably from GitHub's network. No API key is needed for the current
experimental Google Flights collector.

The 29 September local pilot is committed as
`data/live-archive/2026-09-29.jsonl.gz` in the private repository. Because the
archive directory is ignored locally to prevent accidental public uploads,
later files are committed by the hosted workflow with `git add -f`. To bring
hosted observations back to this computer, pull the private repository and run:

```powershell
$env:AIRFARE_DB_PATH = "data/live-observations.sqlite3"
.venv\Scripts\python -m app.archive import
```

Import is idempotent. The dashboard can then read the updated local database.
GitHub schedules are best effort; check the Actions page for missed or failed
runs. The workflow marks a day incomplete unless every configured route and
booking horizon has at least one live fare. An archived, attempted partial day
is reported as a warning; source/parser/validation problems, unattempted cells
and total outages still fail. A missed day cannot be recreated later by
searching current fares.

## Data integrity

### Historical reference data

A free, publisher-reported 5 February 2022 Aertrip scrape can be downloaded and
imported as a **separate reference dataset**:

```powershell
curl.exe -L -f -o data\aertrip-2022-source.csv https://raw.githubusercontent.com/dhairya903/Flights-Dataset/master/data.csv
.venv\Scripts\python -m app.import_historical_aertrip data\aertrip-2022-source.csv
```

This creates `data/historical-reference.sqlite3` with 2,906 valid fare rows and
one preserved rejected source row. The publisher gives only the collection date,
so this is one historical snapshot, not a daily price history. It is excluded
from the live index and dashboard. See [historical data notes](docs/HISTORICAL_DATA.md).

Demo records carry `source_id=demo-simulator` and `is_demo=true`. Google Flights observations carry `source_id=google-flights` and `is_demo=false`. The index API reports its data mode. Each source still needs an access and coverage assessment before a larger collection campaign. Local SQLite files are excluded from version control.
