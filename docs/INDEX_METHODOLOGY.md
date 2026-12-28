# Airfare index methodology

## Two series since 28 December 2026 (ADR-051)

The dashboard shows one source at a time. `configs/index.yaml` names the primary
source and sets each series. Sources are never mixed inside a series.

| | Current series | Earlier series |
|---|---|---|
| Source | `serpapi-google-flights` | `google-flights` |
| Starts | 18 December 2026 | 29 September 2026 |
| Base (100) | geometric mean of 18 to 24 December | each route's first observed day |
| Collected | T+7 daily; other windows about four times a month | five windows daily, with many gaps since mid-November |
| Missing route | estimated, and counted as estimated | left out of the average |
| Too few routes | no index below half of the routes | index on any route |

- **Base week.** Each airline group's base price is the geometric mean of its daily
  medians in the week. T+1, T+15, T+30 and T+45 start on 28 December 2026, their first
  scheduled collection, and that single day is their base. It falls in the holiday
  season, so read these four as provisional and rebase them once a normal period exists.
- **Estimated routes.** A missing route takes its last observed index from the past
  ten days, multiplied by the geometric mean change of the routes seen on both days.
  An estimate only enters the average. It is never stored or shown as a fare.
- **Missing airline.** An airline with at least 10% of quotes over the previous
  seven collected days and none on the latest one is named, and the index is
  described as provisional. The formula does not correct for it.

The text below describes the original method, which the earlier series keeps.

Workflow success is not a certificate of complete coverage. Its optional
operational `--allow-missing` policy can emit a PARTIAL warning for archived,
fully-attempted quote gaps; the default strict check still requires the whole
grid. Index calculations, coverage disclosure, weights and missing-value
treatment are unchanged. See ADR-043.

The guided fare search is independent of the published research basket. MoSPI's
[January 2026 Expert Group report, §3.9](https://mospi.gov.in/uploads/documents/documents/1769772756099-1769670534541-Export_report_CPI_%281%29.pdf)
recommends 21-day domestic and 60-day international advance purchase. Domestic
T+21 is a separate searchable/collectable stratum; it does not change or fill the
existing five research horizons. International T+60 remains a separate planned
specification. See ADR-040 and `ROUTE_SEARCH_STRATEGY.md`.

Matched cells and offer identities now distinguish supplied baggage, refund/
change, payment/discount and price-basis conditions. Unknown terms retain the
existing default grouping with explicit search warnings. Non-economy is excluded
from baseline fare calculations. The formula and equal prototype weights are
unchanged, as are results for historical default-condition observations. Review
flags and personal saved baskets never redefine index membership or weights.

The nationwide Domestic catalogue is separate from the fixed five-route research
basket in `configs/routes.yaml`. Its airport-pair candidates are not basket
members or index weights. Actual national observations do not enter the basket's
ALL aggregate. The research dashboard's quote counts, statuses and source
metadata also exclude national pairs outside the configured basket. Expanding
that published basket requires a separate methodology,
weights and vintage/base decision; see ADR-039. National fare search compares
only one observation date, carrier scope and booking horizon at a time.

This is a research airfare index, not an official CPI release. The initial scope is one-way adult economy nonstop domestic travel. Booking horizons T+1, T+7, T+15, T+30, and T+45 remain separate series.

For each date, route, and horizon, take the median valid total payable fare across observed flights and sources for display. For the index, first take the median within each source, airline, cabin, and fare-family cell. Match those cells to their values on the route's first observed day. The route index is 100 times the geometric mean of matched price relatives (a fixed-base Jevons-style calculation). This reduces false index movement when the available carrier mix changes. The aggregate index is the weighted mean of available route indices. Prototype weights are explicitly equal; DGCA traffic weights can replace them when a verified route-weight dataset is available.

The API reports matched-route coverage and omits missing routes rather than assigning them zero fare. A route or horizon with no valid baseline has no index. Rebase rules and any future quality adjustment must be recorded in `DECISIONS.md` before changing calculations.

If the database contains both demo and live observations, the dashboard index uses live observations only. Demo and live values are never combined in one index.

The dashboard's airline selector limits the same calculation to one observed carrier. The default view combines all observed carriers. A carrier-specific index and the all-carrier index are separate views; neither proves that every operating airline was observed. The route table lists the carrier codes present in the latest selected snapshot.

The [MoSPI CPI 2024 FAQ](https://mospi.gov.in/uploads/documents/documents/1770891066052-Annexure_V.pdf) identifies Jevons for elementary indices and Young/modified Laspeyres for higher levels. This prototype borrows the matched-relative idea; it does not reproduce MoSPI's official basket or weights.

The historical dashboard panel displays the official [MoSPI All India Combined airfare item CPI](https://api.mospi.gov.in/api/cpi/getItemIndex?base_year=2012&series=Current&item_code=6.1.03.3.2.07.0&Format=JSON&limit=200) separately. Its monthly levels use 2012=100, while the research index uses its first observed day=100. The official series does not set, extend, or validate the project's baseline. Months missing from the official response remain gaps in the chart. A 2024-base CPI series would require separate display or a documented linking method.
