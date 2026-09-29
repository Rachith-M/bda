# Airfare index methodology

This is a research airfare index, not an official CPI release. The initial scope is one-way adult economy nonstop domestic travel. Booking horizons T+1, T+7, T+15, T+30, and T+45 remain separate series.

For each date, route, and horizon, take the median valid total payable fare across observed flights and sources for display. For the index, first take the median within each source, airline, cabin, and fare-family cell. Match those cells to their values on the route's first observed day. The route index is 100 times the geometric mean of matched price relatives (a fixed-base Jevons-style calculation). This reduces false index movement when the available carrier mix changes. The aggregate index is the weighted mean of available route indices. Prototype weights are explicitly equal; DGCA traffic weights can replace them when a verified route-weight dataset is available.

The API reports matched-route coverage and omits missing routes rather than assigning them zero fare. A route or horizon with no valid baseline has no index. Rebase rules and any future quality adjustment must be recorded in `DECISIONS.md` before changing calculations.

If the database contains both demo and live observations, the dashboard index uses live observations only. Demo and live values are never combined in one index.

The dashboard's airline selector limits the same calculation to one observed carrier. The default view combines all observed carriers. A carrier-specific index and the all-carrier index are separate views; neither proves that every operating airline was observed. The route table lists the carrier codes present in the latest selected snapshot.

The [MoSPI CPI 2024 FAQ](https://mospi.gov.in/uploads/documents/documents/1770891066052-Annexure_V.pdf) identifies Jevons for elementary indices and Young/modified Laspeyres for higher levels. This prototype borrows the matched-relative idea; it does not reproduce MoSPI's official basket or weights.

The historical dashboard panel displays the official [MoSPI All India Combined airfare item CPI](https://api.mospi.gov.in/api/cpi/getItemIndex?base_year=2012&series=Current&item_code=6.1.03.3.2.07.0&Format=JSON&limit=200) separately. Its monthly levels use 2012=100, while the research index uses its first observed day=100. The official series does not set, extend, or validate the project's baseline. Months missing from the official response remain gaps in the chart. A 2024-base CPI series would require separate display or a documented linking method.
