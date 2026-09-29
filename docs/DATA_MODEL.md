# Data model

`FlightObservation` is the common record produced by every source adapter. It includes source and parser version, observation and departure times, origin and destination IATA codes, airline, flight number, booking horizon, cabin and fare family, base fare, taxes and fees, total payable fare, currency, status, and demo provenance.

The initial sample uses one-way adult economy nonstop flights. An observation is identified by source, collection time, route, departure, airline, flight number, and fare family. Normalization can regenerate canonical records from permitted preserved raw observations.

All timestamps include time-zone information. Currency is INR in the initial scope. Missing, sold-out, unavailable, restricted, invalid, stale, and outlier quotes have explicit statuses and no numeric zero placeholder.

The 2022 Aertrip reference is intentionally not `FlightObservation`: it records
`observed_date` with `DATE_ONLY` precision, route, airline, departure date and
time, INR fare, calculated horizon, source URL, source row number, and original
CSV row. Rejected rows retain their original fields and a validation reason.
