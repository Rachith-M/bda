# Data model

Canonical JSON now explicitly records `ticket_type=ONE_WAY`, `passengers=1` and
`stops=0`, reflecting the existing adapter baseline. Unsupported return/group/
connecting products fail validation. Add nullable `baggage_included`,
`refund_or_change_terms`, `discount_or_payment_condition`, and `price_basis`
(`DISPLAYED_TOTAL` by default, or verified `TOTAL_PAYABLE`). Historical unknowns
remain null; no old displayed total is silently certified as a checkout price.
SQLite's JSON payload supports these additions without rebuilding tables.
Historical default IDs are unchanged; distinct known conditions receive distinct
IDs and matched-product identities. Search derives comparison groups and review
warnings without writing them back. `ROUTE_SEARCH_STRATEGY.md` maps requested
schema names to existing canonical fields and documents exact date semantics.

Dashboard route summaries derive `lowest_fare` from the latest LIVE observation
of each offer on the selected snapshot date and booking horizon, after demo/live
and airline filtering. It is separate from the representative median (`fare`)
and fixed-base route `index`, and is null when no quote is available. This is
an API summary field, not an additional canonical observation field or a change
to the index methodology.

The domestic directory is separate airport metadata with source provenance.
Each ordered pair has a stable `ORIGIN-DESTINATION` identity; reversing it is a
different candidate. Directory rows expose snapshot-scoped minimum and median
quotes only from actual canonical observations. `NOT_COLLECTED`,
`NOT_OBSERVED_ON_DATE`, `NO_QUOTE` and `OBSERVED` are derived directory states,
not additions to `ObservationStatus` or persisted placeholder observations.
The directory snapshot date is pinned across paging, export and comparison;
older fares never fill an unpriced current cell. Candidate existence does not
assert that an airline operates that service. The five-route index basket is
independent of the directory and additional canonical observations.

`FlightObservation` is the common record produced by every source adapter. It includes source and parser version, observation and departure times, origin and destination IATA codes, airline, flight number, booking horizon, cabin and fare family, base fare, taxes and fees, total payable fare, currency, status, and demo provenance.

The initial sample uses one-way adult economy nonstop flights. An observation is identified by source, collection time, route, departure, airline, flight number, and fare family. Normalization can regenerate canonical records from permitted preserved raw observations.

All timestamps include time-zone information. Currency is INR in the initial scope. Missing, sold-out, unavailable, restricted, invalid, stale, and outlier quotes have explicit statuses and no numeric zero placeholder.

The 2022 Aertrip reference is intentionally not `FlightObservation`: it records
`observed_date` with `DATE_ONLY` precision, route, airline, departure date and
time, INR fare, calculated horizon, source URL, source row number, and original
CSV row. Rejected rows retain their original fields and a validation reason.
