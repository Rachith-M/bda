# Scraper contract

An `AirfareScraper` accepts an origin, destination, departure date, and observation timestamp and returns canonical `FlightObservation` records. Each adapter supplies a stable source ID and parser version.

Adapters should preserve permitted raw responses, record source errors as statuses, and avoid leaking source-specific schemas to downstream services. Parser fixtures and contract checks are required when a live adapter is added. The deterministic demo adapter exercises the same interface and is visibly identified as simulated.

The optional AeronPay adapter maps a documented flight-search response into the common model. It filters non-direct, non-INR, and special passenger fares. Its network path has not been exercised without provider credentials; only parser fixtures can be checked locally. Authentication secrets are read from environment variables and are never stored with observations.

The optional Google Flights adapter uses the `flights` package for one-way, one-adult, economy, nonstop searches in INR. It keeps a positive total quote per flight and leaves base fare, taxes, and fare family unspecified when the source does not expose them. It records a missing, parser error, invalid request, or unavailable-source observation when a search produces no usable quote. Its web transport is experimental and can change outside this repository.

Full-grid orchestration can opt into one delayed retry of MISSING cells. It
preserves the original timestamped result and timestamps a retry after pacing.
Explicit non-MISSING outcomes are not retried. An empty adapter list is recorded
as PARSER_ERROR rather than crashing before archival. Parser interpretation and
versions are unchanged; no extra raw page content is retained.
