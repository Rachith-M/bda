# Nationwide domestic discovery and collection

The first planned acquisition was executed on 29 October: ten directed pairs
across all five horizons, 50/50 cells with live quotes and 1,694 new canonical
observations. This is a bounded first sample, not a nationwide sweep. See the
[execution plan](DATA_ACQUISITION_PLAN.md) and
[verified run results](ACQUISITION_RUN_2026-10-29.md).

## What is included

The pinned OurAirports snapshot retrieved on 29 October 2026 has **116 Indian
airports** satisfying all of: `iso_country=IN`, `scheduled_service=yes`, an
airport type of small/medium/large, and a three-letter uppercase IATA code.
It produces **13,340 directed candidate pairs**, including both DELâ€“BLR and
BLRâ€“DEL. Same-airport pairs are excluded. Across five booking horizons there
are **66,700 candidate search cells**.

The source is community-maintained metadata, not an official timetable. This
is coverage of the eligible snapshot, not a claim that it lists every currently
operating Indian airport or that every pair has a nonstop flight. Airport
classification as â€œinternationalâ€ does not exclude its domestic connections.
Connecting itineraries remain outside the existing nonstop fare definition.

Primary sources:

- [OurAirports downloads and public-domain terms](https://ourairports.com/data/).
- [OurAirports data dictionary](https://ourairports.com/help/data-dictionary.html):
  defines `scheduled_service`, airport types, coordinates and IATA fields.
- [AAI operational information](https://www.aai.aero/en/airports/operational-information/all)
  is an official cross-check, not a machine-readable all-route fare feed.

`configs/domestic-airports.json` contains the selection, retrieval timestamp,
source URLs, source CSV SHA-256 and selected airport records. The unmodified
download is preserved locally as `.run/ourairports-2026-10-29.csv`. Refresh with
`python -m app.refresh_airports input.csv --output new-directory.json`; replacing
an existing directory requires the explicit `--replace` option after review.
The application never downloads airport data during a normal search.

## Search strategies

Open Routes for the priced-card explorer. Research tools â†’ Full airport catalogue
opens the complete candidate table; Research index table remains independent.

| Intent | Best starting point | Interpretation |
| --- | --- | --- |
| A known trip | From + To, or `BLR-DEL` / `Bengaluru to Delhi` | Directed exact pair; use airport codes to avoid city ambiguity. |
| Anywhere from a city | Set From; leave To blank; choose lowest quoted fares | Ranks actually observed quotes in this snapshot, not every theoretical service. |
| Destinations into a city | Set To; leave From blank | Both directions exist as separate candidate identities. |
| Budget discovery | Set maximum quoted INR fare and booking window | Excludes unpriced pairs; never replaces an unknown fare with zero. |
| A particular carrier | Catalogue airline filter | Uses observed carrier data; an empty result does not prove the airline has no service. |
| Coverage expansion | â€œNever collectedâ€ / Explore collection gaps | Finds candidate cells for collection planning, not bargains. |
| Compare alternatives | Select up to three pairs | Uses one pinned snapshot date, horizon, carrier scope and data mode. |

Search accepts aliases such as Bangalore/Bengaluru, Bombay/Mumbai,
Calcutta/Kolkata, Cochin/Kochi and Calicut/Kozhikode. The directory also matches
airport names. Reverse-direction search never copies a fare from the opposite
direction. Route index values are not used to rank cheapest tickets.

The server filters and pages results at 12 rows by default, capped at 100.
CSV export includes every filtered pair, not only the visible page. Search
parameters survive in the URL; saved identities stay in optional local browser
storage. A request key prevents old priced rows from appearing under new filters.
Opening a pair reads stored observations only; it makes no fare-source request.

The catalogue distinguishes `NOT_COLLECTED`, `NOT_OBSERVED_ON_DATE`, `NO_QUOTE`
and `OBSERVED`. These are directory presentation states, not fabricated canonical
observations. A MISSING adapter response is not proof that no nonstop service
operates. Historical prices are not substituted for a missing current snapshot.

## Collection strategies and limits

At four-second pacing, 66,700 searches require at least **74.1 hours**, excluding
network time and retries. One sweep cannot be a same-day observation under the
current collector. At an optimistic 25 additional searches/day, one visit to each
candidate cell would take 2,668 days, with different observation dates. Many
pairs may have no nonstop service. Do not call this complete nationwide pricing.

The planning CLI reads supported airport codes through the installed adapter
before generating a plan; it makes no fare requests. With `flights==0.9.0`, ten
directory airports are not supported by the library: AVR, GDB, JGB, JLG, MZS,
RDP, REW, SAG, SDW and UKE. Automatic plans exclude them and focused requests
reject them; the complete directory remains searchable and unpriced. This is
an adapter limitation, not evidence that those airports have no service. Install
the existing optional dependency with `python -m pip install -e ".[scrape]"`
before using the planning CLI.

The new planner offers:

1. **Reverse first:** prioritize the reverse of the five pilot directions; useful
   for initially filling the obvious directional gap across the five horizons.
2. **Focused:** explicitly selected routes and horizons, useful for saved routes
   or a reviewed sampling extension. No unrelated pairs are added to a focus plan.
3. **Balanced discovery:** rotate origins and horizon order, prioritize never
   attempted cells, then least-recently attempted cells. This avoids repeatedly
   starting with the same alphabetical airport or only revisiting known prices.

Plans contain at most **25 searches**. Pilot collection, its recovery attempts
and domestic discovery share a **50 application-search daily ceiling** in the
restored canonical store. The underlying source library may make its own fetch
retries. Plans recheck the budget and existing cells before each request, pace
at four seconds, stop at an Indian date boundary and stop after two consecutive
source/parser failures. No plan reattempts a same-day cell. Today's explicit
source/access/parser errors suppress automatic national planning entirely.

Run collectors sequentially. The budget is based on recorded/restored attempts,
not a distributed quota service. Separate computers with unsynchronized stores
cannot coordinate the quota; restore the current archives before planning.

Example, from the repository root with the working Python environment:

```powershell
$env:AIRFARE_DB_PATH = "data/live-observations.sqlite3"
python -m app.archive import
python -m app.domestic_plan --routes BLR-DEL,BOM-DEL --horizon 7 --output .run/focused-plan.json
# Review the plan; generation makes no fare requests.
python -m app.domestic_collect .run/focused-plan.json
```

Use a fresh output filename for a new plan. A stale date, changed directory
version, duplicate cell or oversized plan is rejected. Execution appends actual
canonical observations, including explicit failures. It restores any existing
same-day local archive before writing an updated canonical archive, then exits
unsuccessfully if cells were not attempted or returned source/parser/validation
errors. MISSING and SOLD_OUT are completed discovery outcomes, with no numeric
price; they do not prove the candidate has no operating service. Discovery
does not require a live fare from every theoretical airport pair.

The updated daily workflow runs the pilot first. Only a manual dispatch with
`discover_domestic=true` prepares a balanced plan using the remaining quota.
National failures do not prevent archive preservation. The default strict
research check is retained; the workflow's operational check reports safe partial
coverage as a warning under ADR-043. The national catalogue is not a 13,340-route
completeness requirement. This workflow change takes effect only
when the updated code/workflow is merged into the hosted repository's main branch.
No nationwide fare collection was triggered while building this feature.

For frequent nationwide pricing, first obtain a permitted, current nonstop
schedule graph to reduce irrelevant pairs, then assess an authorized structured
fare feed and its coverage/quota. The current public-search pilot is not evidence
of permission, availability or capacity for an exhaustive collection campaign.

## Statistical boundaries

`configs/routes.yaml` remains the five-route fixed research basket. National
discovery observations can share the canonical store and archives but do not
enter its ALL-route aggregate. A separate documented basket/vintage and weights
decision is required before expanding the published research index. Demo and
live records remain separate; booking horizons are never blended.

## Verification

Backend tests cover the airport import/provenance, pair generation, reverse
identities, latest-offer pricing, missing dates, mode separation, filtering,
paging/exports, fixed-basket independence, quotas, source stops, stale plans,
duplicate cells and midnight. Browser checks use temporary demo data, never
new live observations, and exercise all 13,340 candidates.

The 29 October local fixture measurements returned approximately 30â€“62 ms for
an exact directed query, 31â€“66 ms for an origin query, and 228â€“484 ms for
quote/budget and broad queries. Responses contained at most 12 rows. These are local API
samples over a small observation store, not production latency or load guarantees.
Raw measurements/screenshots are ignored under `.preview/domestic/`.

The production build, 50 backend tests, seven pure finder checks, and dashboard,
finder and national-catalogue browser suites pass. Automated catalogue checks
cover WCAG tags and 320/390/768/1440px layouts; they are not a substitute for
assistive-technology or physical-device testing. The build retains existing
large graphics/chart chunk advisories and tests emit one TestClient dependency
deprecation warning. Spark execution was not rerun on this Windows environment.
