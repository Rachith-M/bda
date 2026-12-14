# Scraper contract

> `serpapi-google-flights-1`: one adult, economy, one way, nonstop, INR. Unpriced
> listings are skipped, never stored as zero. Airline codes come from the flight
> number, matching `google-flights`.


Hosted full-grid runs can pin `--observation-date`; a date other than today's
Indian date is rejected before requests. The opt-in archive operational policy
distinguishes fully recorded MISSING/SOLD_OUT gaps from source, access, parser,
validation, unattempted-cell and total-outage failures. The default strict
completeness check is retained. Adapter interpretation and parser versions do
not change for this workflow fix; see ADR-043.

The optional local saved-basket runner (`python -m app.search plan.json`) reuses
the existing AeronPay adapter with exact baseline SearchRequests. It validates
the full plan before network access, supports domestic T+21 separately from the
index grid, paces requests, skips same-day attempts and bounds source usage.
Empty/mismatched responses become PARSER_ERROR, exceptions SOURCE_UNAVAILABLE;
an access restriction stops the plan. Provider credentials/permission are still
required. No parser interpretation changed and no raw retention was added.
New search APIs only read recorded observations; Google web collection cannot
be invoked by them. See `ROUTE_SEARCH_STRATEGY.md` for limits and configuration.

An `AirfareScraper` accepts an origin, destination, departure date, and observation timestamp and returns canonical `FlightObservation` records. Each adapter supplies a stable source ID and parser version.

Adapters should preserve permitted raw responses, record source errors as statuses, and avoid leaking source-specific schemas to downstream services. Parser fixtures and contract checks are required when a live adapter is added. The deterministic demo adapter exercises the same interface and is visibly identified as simulated.

The optional AeronPay adapter maps a documented flight-search response into the common model. It filters non-direct, non-INR, and special passenger fares. Its network path has not been exercised without provider credentials; only parser fixtures can be checked locally. Authentication secrets are read from environment variables and are never stored with observations.

The optional Google Flights adapter uses the `flights` package for one-way, one-adult, economy, nonstop searches in INR. It keeps a positive total quote per flight and leaves base fare, taxes, and fare family unspecified when the source does not expose them. It records a missing, parser error, invalid request, or unavailable-source observation when a search produces no usable quote. Its web transport is experimental and can change outside this repository.

Full-grid orchestration can opt into one delayed retry of MISSING cells. It
preserves the original timestamped result and timestamps a retry after pacing.
Explicit non-MISSING outcomes are not retried. An empty adapter list is recorded
as PARSER_ERROR rather than crashing before archival. Parser interpretation and
versions are unchanged; no extra raw page content is retained.

National discovery uses the same Google Flights adapter and canonical records.
Its separately generated plan validates directory version, date, route,
departure and horizon before any request. At most 25 cells per plan share the
50 application-search/day budget with pilot collection and recovery. Execution
rechecks usage before every request, skips same-day attempts, preserves explicit
failures, enforces four-second pacing and stops on the Indian date boundary or
two consecutive source/parser errors. An empty adapter response is PARSER_ERROR.
No adapter/parser version or interpretation changes accompany this expansion.
The adapter exposes its locally supported airport codes for planning. The CLI
excludes unsupported airports from automatic acquisition plans and rejects
unsupported focus requests while keeping those entries in the catalogue.
Plan completion requires an actual LIVE/MISSING/SOLD_OUT outcome for every
cell and no source/parser/validation error. A no-quote discovery result never
becomes a zero fare or proof that the service does not operate.

The installed `flights==0.9.0` transport calls Google Flights' web backing
`GetShoppingResults` endpoint. The adapter receives decoded library objects
and applies its existing canonical mapping; it does not use an official bulk
API. No parser interpretation or version change was made for the focused
29 October acquisition run. Only normalized canonical results are retained.
