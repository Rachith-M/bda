# Historical airfare data

## Official monthly airfare CPI benchmark

MoSPI publishes an [All India Combined airfare item index](https://api.mospi.gov.in/api/cpi/getItemIndex?base_year=2012&series=Current&item_code=6.1.03.3.2.07.0&Format=JSON&limit=200) for "air fare (normal): economy class (adult)". The official API response is preserved at `data/mospi-airfare-cpi-2012.json`; it currently contains 141 monthly records from January 2014 through December 2025, base 2012=100. It is an official *index* series, not individual ticket quotes, and has no route, airline, or booking-horizon breakdown. Missing published months are left as gaps. Refresh the preserved response with `.venv\Scripts\python -m app.fetch_mospi`; the command validates the item, base year, index values, record count, and duplicate months before replacing the file. The dashboard serves these records through `/api/benchmark/mospi-airfare` without inserting them into the research observation store.

MoSPI revised CPI to base 2024=100 in 2026. This panel intentionally stops with the available 2012-base item series; it does not splice different base years or imply that MoSPI's series is the project's fixed-route index history.

## Imported Indian reference snapshot

The [Flights-Dataset publisher](https://github.com/dhairya903/Flights-Dataset)
states that it scraped Aertrip on **5 February 2022** for nonstop economy flights
departing **14–28 February 2022**. The published `data.csv` has 2,907 rows across
10 directed routes involving Mumbai, Delhi, Bengaluru, Hyderabad, Kolkata, and
Chennai. The source does **not** publish the exact time of collection, flight
number, fare rules, or a base fare/tax split. Its price unit is treated as INR
based on the Indian source; this is a research assumption, not an explicit
currency field in the CSV. No license file was found in the publisher repository
when inspected on 29 September 2026, so keep the downloaded source local.

The importer validates the source without altering it. It stores 2,906 fares in
`data/historical-reference.sqlite3`; one row is retained in
`historical_rejection` because its price cell contains `HYDMAA`. The source file
remains at `data/aertrip-2022-source.csv` and its SHA-256 is recorded in
`historical_source`. Repeating the import is idempotent. If the publisher file
changes, the importer requires a review before accepting it.

Run:

```powershell
curl.exe -L -f -o data\aertrip-2022-source.csv https://raw.githubusercontent.com/dhairya903/Flights-Dataset/master/data.csv
.venv\Scripts\python -m app.import_historical_aertrip data\aertrip-2022-source.csv
```

Query the reference database with Python's built-in SQLite module or any SQLite
viewer. For example:

```sql
SELECT origin, destination, airline, departure_date, horizon_days,
       CAST(total_fare AS REAL) AS total_fare_inr
FROM historical_fare
WHERE origin = 'DEL' AND destination = 'BOM'
ORDER BY departure_date, airline;
```

This is **one observed day**, not a daily index history. Its departure dates
produce booking horizons T+9 through T+23, so the data do not fill most of the
project's T+1/7/15/30/45 daily cells. It must remain separate from the 2026
Google Flights index because source, sampling, and fare definitions differ.

## Other investigated sources

- [Travelpayouts' Aviasales Data API](https://support.travelpayouts.com/hc/en-us/articles/203956163-Aviasales-Data-API)
  includes `found_at` but documents a seven-day cache and requires a partner token.
- [Piratefly's public dataset](https://huggingface.co/datasets/DeusHorizon/flight-fare-history)
  includes Indian city pairs and June–September 2026 route aggregates. Its
  downloadable `daily/*.json` files inspected on 29 September contained global
  daily summary totals, not per-route daily quotes. Aggregates are in EUR and
  lack airline and fixed booking horizon, so they are unsuitable for our index.
- Google Flights' current search history, where shown, may offer recent price
  context. It is not verified as a free, complete, airline-level historical
  microdata source for the project's fixed-horizon basket.

To obtain a comparable longitudinal index, continue the project's daily
collection with the same routes, horizons, cabin, source configuration, and
capture time. Preserve the unmodified source result where practical, and record
collection failures as explicit statuses rather than backfilling missing prices.
