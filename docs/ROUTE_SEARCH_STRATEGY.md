# Route search and collection strategy

Implemented 30 October 2026 in the existing React/FastAPI/SQLite application.
This is a research observation service, not an official CPI or booking engine.

## Existing work and focused gaps

Preserved: the five dashboard views, dark styling, India/globe scenes, airport
directory, route finder, saved identities, comparisons, CSV import/export,
canonical SQLite observations, daily archives, source adapters, historical MoSPI
benchmark and fixed five-route index. Existing tests passed before adding tests.

The catalogue previously searched stored route summaries; saving routes did not
run a standardized basket. Quote inspectors omitted several comparability
fields. The baseline was implicit, and T+21 was absent. Authorized API credentials
are unavailable; the experimental Google transport is not an authorized bulk API.

Research tools in the Routes view opens exact fare search as a separate workflow.
It resolves city aliases and airport codes, previews conditions, shares saved
route identities with both existing catalogues, and sequentially checks up to
25 selected directions. A basket pins the same observation date, horizon,
source filter and airline filter. Completed rows survive cancellation and
individual request failures. Existing analytical filters remain independent.
Search results retain their executed scope even if the form changes afterward.

## Official guidance, verified on 30 October 2026

The [MoSPI January 2026 Expert Group report, Â§3.9, printed page 14
(PDF page 20)](https://mospi.gov.in/uploads/documents/documents/1769772756099-1769670534541-Export_report_CPI_%281%29.pdf)
recommends advance purchase of **21 days domestic / 60 days international**, using
popular routes supplied by DGCA. These are recommendations for CPI 2024 price
collection, not a universal booking rule or evidence that this project reproduces
the official index. The report's earlier discussion on printed page 219 also
supports specifying carriers rather than rotating to the cheapest carrier.

The [MoSPI CPI 2024 FAQ, questions 8 and 27](https://mospi.gov.in/uploads/documents/documents/1770891066052-Annexure_V.pdf)
describes weekly online price collection and airfare collection through prominent
online platforms. Our daily research schedule and review thresholds below are
project recommendations, not additional MoSPI requirements.

Implement T+21 as its own domestic search and collection horizon. Existing
T+1/7/15/30/45 history, baseline dates, equal weights and 25-cell collection grid
remain unchanged. Search opens at T+7 to make the available research sample
useful immediately; T+21 is explicitly labeled in advanced settings. No older
T+21 observations can be reconstructed by searching today. T+60 international
requires a separate international airport directory, basket, currency strategy
and adapter validation; it is documented but deliberately rejected domestically.

## Parameter decisions

| Parameter | Why it changes price/comparability | Treatment |
| --- | --- | --- |
| Origin and destination | Airport access, supply and fees differ | User chooses exact IATA airports, or unambiguous city aliases |
| Direction | Demand can differ in each direction | Ordered `origin-destination`; reverse is a separate basket member |
| Travel date | Seasonality, weekdays, events and inventory | Derived and previewed from observation date + selected lead time; never substituted |
| Booking lead time | Inventory and advance-purchase pricing differ | Default existing T+7; advanced independent T+1/15/21/30/45 |
| One-way / return | Return pricing can be nonlinear | Fixed one-way; unsupported alternatives fail validation |
| Passengers | Group inventory and passenger categories change quotes | Fixed one adult, no children/infants; groups need another specification |
| Cabin | Material product-quality difference | Fixed economy; non-economy excluded from fare summaries and indices |
| Stops | Connection time and product differ | Fixed nonstop (zero stops); no silent connecting fallback |
| Airline | Network and service-quality differences | Default all observed; advanced exact recorded code/name; carrier retained in comparison cells |
| Fare family | Inclusions and restrictions change quality | Record source family; unknown remains explicit; separate matched cells |
| Baggage/inclusions | A cheaper fare may include less | Record nullable description; warn if unknown; different known terms stay separate |
| Refund/change rules | Flexibility has value | Record nullable terms; separate products and warn on changes |
| Website/source | Distributor pricing and service fees differ | Default all recorded, advanced source selection; retain source in matched cells |
| Search timestamp | Inventory changes within the day | Preserve aware timestamp; display IST; pin observation date across basket |
| Availability | An empty search is not proof of sold-out inventory | Preserve explicit status and null fare; unattempted searches create no observation |
| Currency | Exchange-rate movements can distort airfare movement | INR only; reject other currencies, no implicit conversion |
| Taxes/mandatory fees | Consumer pays more than base fare | Retain known base/taxes/fees and source total; reconcile known components |
| Coupons/payment conditions | Eligibility and payment method may differ | Record nullable conditions; do not assume an unconditional discount |

One-way, single-adult, economy, nonstop is a repeatable narrow baseline. It
underrepresents families, connecting markets and flexible/premium travel. A
candidate pair is not a verified nonstop service. Additional product classes
need separately versioned specifications and series, not pooled observations.
The current canonical contract rejects return tickets, multiple passengers and
connections rather than pretending to support them. Existing free-form cabin
records remain readable, but non-economy does not enter baseline fare calculations.

Airport-aware selectors show code, city and airport name. A city resolving to
multiple airports requires an explicit code. Nearby airports are not silently
equivalent; they remain separate choices in the directory, with their own name.
No unverified distance or ground-travel recommendation is shown.

## Route basket and expansion

Retain `configs/routes.yaml` as the existing research vintage, not a claim of
national representativeness. The personal saved basket is an operational search
selection and has no index weights. The directory's 13,340 directed candidates
are discovery metadata, not demonstrated airline services.

For a representative next vintage, obtain and archive the relevant official
DGCA city-pair passenger table, its reference period and licence/access terms.
Use traffic-ranked trunk routes plus prespecified geographic strata (north,
south, east, west, northeast, central and island/regional access), airport size
and observed source coverage. Document omitted/unsupported markets and achieved
coverage; source availability alone must not define representativeness. Do not
invent traffic weights: the current project has no verified DGCA weighting file.

Freeze membership, direction, specification, source panel, weight reference and
base period for a vintage. Add exploratory directions without putting them into
the fixed aggregate. Publish an expanded weighted series only after documenting
a new vintage/base or overlap-linking decision; preserve the old series. Build
international routes, T+60 and weights separately before any explicit aggregation.

## Sources and permitted integration boundary

| Source | Verified method/access | Current implementation |
| --- | --- | --- |
| AeronPay | [Official search API](https://developers.aeronpay.in/reference/search-flight) requires client ID and secret; documents one-way, adults, direct filter, cabin/date and INR fares | Existing adapter reused by downloadable collection plans; fixtures pass. Needs authorized credentials, provider terms/quota confirmation and a real pilot. Credentials alone are not proof of permission for research reuse. |
| Google Flights | Existing installed `flights` transport uses a backing web endpoint, not an authorized bulk API. [Google terms](https://policies.google.com/terms) and applicable service/access rules must be assessed. A robots check is not a licence. | Historical observations and legacy pilot tools preserved. New search performs no Google requests and plan runner rejects this source. Sustained automatic access remains unresolved. |
| Air India | [Official terms, Â§7](https://www.airindia.com/in/en/terms-and-condition.html) require express written permission for automated monitoring/copying | No direct adapter or implied authorization. Obtain written permission or an authorized distribution feed first. |
| Air India Express | [Official terms of use](https://www.airindiaexpress.com/termsofuse) identify prior written consent for automated screen capture; the current page is client-rendered and its full body was not extractable in this audit | No direct adapter. Recheck the full terms and obtain permission before integration. |
| Other airline/OTA portals | No source-specific permitted method or credentials verified in this task | Not connected. Do not infer permission from publicly visible fares or an open-source scraper. |
| Demo simulator | Local deterministic test data | Retained and visibly labeled; never pooled with live data |

Use approved airline and OTA adapters behind `AirfareScraper`. Prefer structured
authorized feeds; otherwise establish a permitted method and retention rules
first. Different sources may show different inventory, distribution/service
fees, cached quotes, fare families or payment discounts; retain those distinctions.
Do not bypass CAPTCHAs, authentication, access controls, anti-bot protections or
rate limits. Stop an authorized plan on an access restriction. No live fare
network request was made while implementing this feature.

## Repeated collection workflow

1. Restore validated archives into the intended live store. Check source
   authorization, credentials, provider quota, basket version and existing
   attempt counts. Run only one collector against a synchronized store.
2. Use a stable daily window, recommended **08:45â€“09:15 IST**, consistent with
   the existing 08:47 schedule. Daily research sampling exposes volatility;
   a weekly CPI-aligned extract can be derived separately. Record actual times
   and missed windows rather than backdating. Rotate or balance route order
   in a documented manner if a larger panel cannot fit the window.
3. Routes â†’ enter a connection or build the saved basket â†’ choose a horizon in
   Research settings â†’ select route or basket â†’ download collection plan.
   A plan is a reusable specification. It deliberately has no historical date;
   execution determines that day's departure as IST date + exact horizon.
4. Configure the authorized provider credentials in the local process, then run
   `python -m app.search airfare-collection-plan.json`. The plan runner validates
   the whole plan first, limits it to 25 unique directions at one horizon,
   reuses `AeronPayScraper`, waits four seconds between cells, skips restored
   same-day attempts, and caps this source at 25 distinct application attempts
   per IST day. The cap counts stored attempts from other collection entry
   points too. Provider limits may be lower and always take precedence. No
   automatic retry is added; source/access/parser outcomes remain recorded.
5. Validate exact request/response route, departure, timestamp, horizon, cabin,
   source and demo provenance. Empty adapter lists or mismatches become
   `PARSER_ERROR`; exceptions become `SOURCE_UNAVAILABLE` without logging private
   response text. Stop on a date boundary, an access restriction, or two
   consecutive source/parser failures. Print outcomes, never credentials.
6. Store canonical rows using the existing store and stable deduplication IDs.
   Preserve raw data only under the source's applicable retention permission;
   no new raw logging was added. Do not mutate earlier observations.
7. Run the quality checks below; archive and review outcomes before publishing.
   Search the saved basket again to compare the newly recorded snapshot.
8. Calculate only the original configured index horizons/routes automatically.
   A T+21 collection is available through search, but joining an official-style
   published series requires a separate basket/base decision. Export non-price
   outcomes too so missingness remains interpretable.

This is a local, sequential research runner. Its daily budget is enforced from
stored attempts, not a transactional multi-process queue. Do not run competing
collectors. Downloaded plans do not schedule jobs or activate hosted collection.
The legacy `app.archive` and Spark jobs are specifically for Google-source
archives; they do not back up new AeronPay collections. Back up the canonical
SQLite store with SQLite's backup API and keep the exported observations/plan
for audit. Extending that hosted archive path to another source is future work.

## Price definition and quality checks

Target the unconditional amount payable for the specified one-adult itinerary,
including mandatory taxes and unavoidable fees where disclosed. Optional seats,
insurance, meals and extra baggage are not silently added. Record the eligibility
of discounts. When the source exposes only a search total, use `DISPLAYED_TOTAL`
and warn that checkout charges are unverified; use `TOTAL_PAYABLE` only when
supported. Never infer a tax split, included baggage, refundability or an
unconditional payment price. The new fields default to unknown for old records.

| Check | Implemented behavior / review action |
| --- | --- |
| Exact duplicates | Existing SHA-256 identity and insert-ignore; historical default IDs unchanged; distinct known conditions have distinct IDs |
| Repeated offers | Latest same-day per source/carrier/flight/family/conditions in new search; a later explicit withdrawn offer supersedes its earlier live quote |
| Missing values | Positive fare required for LIVE; no non-live numeric fare; nullable components/conditions shown as unknown |
| Currency/components | INR validation; known components nonnegative and reconcile to total within existing tolerance |
| Stale observations | New search warns after 24 hours without changing stored status or treating history as a current offer |
| Route/date/product mismatch | Exact search filters; plan runner rejects mismatched adapter output and records parser failure |
| Condition changes | Distinct comparison identities; known conditions added to matched index cells; warn when prior same offer conditions differ |
| Implausible movement | New search flags a change greater than 50% against prior observed same offer/horizon with identical known conditions; review flag, no automatic deletion or imputation |
| Source failures | Explicit statuses, null fares and explanatory copy; retry read requests or configure access, never synthesize a price |
| Unattempted cell | Derived NOT_COLLECTED search state; does not create a fake observation |
| Demo provenance | Prefer live mode when present; demo results visibly simulated; no mixed index |

Unknown inclusions still limit comparability even if two observations both have
null metadata. Matching unknowns is a continuity assumption of the existing
research index, not evidence that product quality was verified. New search
warnings expose this limitation. The median and matched-cell index are different
statistics from the lowest displayed quote.

The existing index's same-day LIVE-offer selection remains unchanged except for
excluding non-economy and distinguishing known conditions. The stronger
withdrawal-aware selection is scoped to the new search; no historical index
observations are rewritten or retroactively removed.

## Canonical field mapping

Reuse existing names: `origin`, `destination`, `departure_date`, `observed_at`,
`horizon_days`, `cabin`, `source_id`, `airline`, `fare_family`, `base_fare`, `taxes`,
`fees`, `total_fare`, `currency`, `status`, `parser_version`, `is_demo` and permitted
`raw_payload`. Direction derives from ordered IATA codes, not a duplicate column.
Add only `ticket_type=ONE_WAY`, `passengers=1`, `stops=0`, nullable
`baggage_included`, `refund_or_change_terms`, `discount_or_payment_condition` and
`price_basis`. Old canonical JSON loads with backward-compatible defaults; no
table rebuild is needed. Do not reclassify old displayed totals as final prices.

## Run and verify

The existing `.venv` on this workspace references an unavailable Python path.
A functioning `.run/runtime-py312` already exists; alternatively create a fresh
virtual environment with the Python installation on your machine.

```powershell
$env:AIRFARE_DB_PATH = "data/live-observations.sqlite3"
.run\runtime-py312\Scripts\python.exe -m uvicorn app.api:app --reload
# In a second terminal:
.\frontend\run.ps1 dev
```

Open `http://localhost:5173/#routes`. Do not seed a research store for this task.
API configuration does not automatically load `.env`; set variables in the
process or use your environment manager. Leave credentials out of plan files.

```powershell
.run\runtime-py312\Scripts\python.exe -m pytest -q --basetemp .run/fare-search-tests
.\frontend\run.ps1 build
# From frontend/:
npm.cmd run check:fare-search-unit
npm.cmd run check:fare-search
```

The browser suite defaults to an isolated demo API at 8012 and frontend at 5184;
start them against a disposable store with `AIRFARE_DB_PATH`, matching
`AIRFARE_CORS_ORIGINS`, and `VITE_API_BASE_URL`. Set APP_URL/API_URL for other
isolated ports. Automated WCAG scans complement keyboard checks; physical-device
performance and authorized live-provider reliability remain unmeasured.

Validation evidence for this change: 74 backend tests, 11 combined finder/search
engine checks, production build, and guided-search/domestic/finder browser
suites pass. The live-store audit is read-only: 8,171 records validate with zero
ID changes and SQLite integrity `ok`. All five historical index trends, route
medians and aggregate values match the repository baseline. Existing large lazy
bundle advisories and the installed FastAPI test-client deprecation warning
remain. Browser fixtures use explicitly simulated observations, not live fares.
