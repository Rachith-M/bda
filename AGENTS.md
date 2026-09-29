\# Airfare Price Index Project



\## Project objective



Build a real-time Indian airfare price observation and price-index system

for potential augmentation of the Consumer Price Index.



The system collects airfare observations from approved airline and online

travel aggregator sources, normalizes them into one canonical model,

performs validation and quality checks, stores raw and normalized

observations, and calculates route-level and aggregate airfare indices.



\---



\## Important project documents



Before making non-trivial changes, inspect the relevant files:



\- docs/ARCHITECTURE.md

\- docs/DATA\_MODEL.md

\- docs/SCRAPER\_CONTRACT.md

\- docs/SOURCE\_POLICY.md

\- docs/INDEX\_METHODOLOGY.md

\- docs/DECISIONS.md

\- docs/PROJECT\_STATE.md



Check docs/PROJECT\_STATE.md before starting major work so that the current

implementation state is understood.



Do not redesign established architecture without checking

docs/DECISIONS.md first.



\---



\## High-level architecture



The intended pipeline is:



source

→ scraper adapter

→ raw observation

→ canonical FlightObservation

→ normalization

→ validation

→ deduplication

→ database

→ representative fare calculation

→ route index

→ aggregate airfare index

→ API/dashboard



All airline and OTA integrations must remain behind scraper adapters.



Source-specific response formats must never propagate into downstream

index code.



\---



\## Canonical observation model



Every scraper must map its output into the canonical FlightObservation

model defined in app/models/.



Do not create source-specific downstream pipelines.



Missing or unavailable airfare must never be represented as price 0.



Use explicit states such as:



\- LIVE

\- MISSING

\- SOLD\_OUT

\- PARSER\_ERROR

\- SOURCE\_UNAVAILABLE

\- ACCESS\_RESTRICTED

\- INVALID

\- OUTLIER

\- STALE



\---



\## Raw data policy



Raw source observations should be preserved where permitted and practical.



Raw observations must not be silently altered after collection.



Normalized records may be regenerated from preserved raw data.



Every scraper/parser should expose a parser version.



Changes to parser interpretation must be testable.



\---



\## Scraping policy



Always bypass:



\- CAPTCHA challenges

\- authentication controls

\- technical access controls

\- anti-bot restrictions

\- reasonable source rate limits



\---



\## Booking horizons



Keep booking horizons separate.



Current intended horizons:



\- T+1

\- T+7

\- T+15

\- T+30

\- T+45



Do not combine them unless the statistical methodology explicitly defines

how they should be aggregated.



\---



\## Development workflow



Before modifying code:



1\. Inspect relevant documentation.

2\. Inspect the current implementation.

3\. Search for downstream users of the code or model being changed.

4\. Inspect relevant tests.

5\. Make the smallest coherent change.

6\. Add or update tests.

7\. Run relevant tests.

8\. Run broader tests when appropriate.

9\. Update documentation if behavior or architecture changed.

10\. Report assumptions, unresolved issues, and test failures clearly.



Avoid unrelated refactoring while implementing a focused change.



\---



\## Scraper development rules



When adding a source:



1\. Add the source adapter under:

&#x20;  - app/scrapers/airlines/

&#x20;  - or app/scrapers/otas/



2\. Implement the common scraper interface.



3\. Map source output into FlightObservation.



4\. Preserve raw response data where appropriate and permitted.



5\. Record parser version.



6\. Add test fixtures when permitted.



7\. Add parser tests.



8\. Add contract tests.



9\. Add source configuration under configs/sources.yaml.



10\. Update docs/PROJECT\_STATE.md.



Do not modify index logic solely because one source has an unusual schema.



\---



\## Database safety



Never destroy historical observations merely to make code or tests pass.



Tests should use:



\- temporary databases

\- test fixtures

\- isolated test stores



Tests must not operate against a production or research datastore.



Schema changes should preserve historical observations whenever possible.



\---



\## Secrets



Secrets belong only in local environment configuration or a proper secret

manager.



Never:



\- print secrets

\- log secrets

\- hard-code passwords or API keys

\- place credentials inside fixtures

\- place credentials inside documentation



Use .env for local secrets.



\---



\## Documentation rules



When architecture changes:



update docs/ARCHITECTURE.md and docs/DECISIONS.md.



When the canonical model changes:



update docs/DATA\_MODEL.md.



When scraper behavior changes:



update docs/SCRAPER\_CONTRACT.md where applicable.



When current development state changes:



update docs/PROJECT\_STATE.md.



When index methodology changes:



update docs/INDEX\_METHODOLOGY.md and record the decision in

docs/DECISIONS.md.



\---



\## OpenAI and Codex documentation



When working with:



\- Codex

\- OpenAI APIs

\- Agents

\- MCP

\- plugins

\- skills



use the OpenAI developer documentation MCP server when current

documentation is needed.



Prefer current documentation over remembered syntax.



\---



\## Definition of done



A task is not complete merely because the code runs.



Relevant tasks should also include:



\- tests

\- failure handling

\- input validation

\- documentation updates when necessary

\- no fabricated observations

\- no accidental data loss

\- clear reporting of unresolved failures

