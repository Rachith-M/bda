# Source policy

Each live source needs a documented access assessment, collection method, rate budget, source configuration, and parser version. Prefer an authorized structured feed when one is available. Record `ACCESS_RESTRICTED` or `SOURCE_UNAVAILABLE` when an adapter cannot produce a quote, and keep other sources running.

Raw responses are retained only when permitted and practical. Demo observations must remain labeled as demo throughout storage, API responses, and the dashboard. Source access and coverage are displayed so users can distinguish a market signal from a collection gap.

The official MoSPI CPI item-index API is used only as a free, read-only historical benchmark. Its response is preserved separately and is not treated as collected flight fares. Refreshes use one filtered request for one item and never fill absent months with estimates.

`app.import_csv` can ingest a user-provided dataset with explicit source and data mode; it does not manufacture observations. The Google Flights web collector below is an experimental, zero-cost research source; its access terms and long-term reliability still require assessment.

The separate 2022 Aertrip reference import uses the publisher's public CSV,
not automated access to Aertrip. The publisher did not include an explicit
license or exact collection time. The file and derived database are retained
locally, attributed to the publisher, and excluded from the live index.

The hosted daily collector uses the same Google Flights adapter, request pace,
and failure statuses as the local pilot. It runs only in a private repository.
GitHub-hosted network access may differ from a local machine; a successful local
pilot does not establish that the hosted runner can collect every cell.

## Initial source assessment (28 September 2026)

- [Air India's terms](https://www.airindia.com/jp/en/terms-and-condition.html) require written permission for automated copying or scraping of its website, so it has not been connected.
- The [Amadeus Self-Service portal](https://admin.developers.amadeus.com/) states that it was decommissioned on 17 July; old Self-Service examples are not a viable new-account path.
- The government [AirSewa open-data catalog](https://ap.data.gov.in/catalog/airsewa) describes flight schedules and status, rather than airfare quotes.
- [AeronPay's flight-search API](https://developers.aeronpay.in/reference/search-flight) documents India-oriented flight offers with INR base fare, taxes, and total fare, but requires client credentials. Its adapter is disabled until access is obtained and checked.
- The open source [`flights` library](https://github.com/punitarani/fli) reads the public Google Flights search page without a paid fare API. A 29 September 2026 pilot returned 56 nonstop economy quotes in INR for DEL–BOM, departing 6 October. The project keeps only normalized observations, with no copied page payload. The source can change or block collection, and visible search quotes may differ from a final booking price. Google's site terms and any required permission should be assessed before a sustained or public collection campaign.

The 29 September 2026 sample covers all 25 configured route and horizon cells with 842 valid quotes from one public metasearch source. It remains one day's observation, so it does not establish a trend or nationwide market coverage. Ordinary full-grid collection plans at most 25 searches per invocation, skips cells already quoted on that date, spaces new searches four seconds apart, and stops after two consecutive source or parser failures. The underlying library may retry individual fetches; this project adds no parallel fan-out.

As of 28 October, hosted collection opts into one MISSING-only recovery pass
after a 60-second cooldown, retaining four-second pacing. The application budget
is at most two searches per cell/date (50 for the configured grid), counting
restored attempts on reruns. Successful cells and non-MISSING outcomes are never
retried in this mode. Any explicit source/access/parser error suppresses the
recovery pass. Retries stop at the Indian observation-date boundary. Original
MISSING records remain stored even when a later quote succeeds. Persistent gaps
still fail the strict coverage check; no unavailable price is fabricated.
