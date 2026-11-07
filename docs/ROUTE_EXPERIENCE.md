# Route explorer: simple first, powerful on demand

## What changed

The Routes page previously stacked an exact-search form, its basket and source
settings, two catalogue choices, another finder, analytical tables and a spatial
scene. Several unrelated filters looked like they controlled the same results.

The default is now one explorer with one command field and priced route cards.
Users can start with a known direction, an origin, or an amount, and immediately
see saved routes, compare up to three alternatives or inspect the actual offers.
The first results fit in the desktop viewport. Direct links skip the cinematic
intro; the other views keep their existing presentation.

## Primary journey

- Type `Bangalore to Delhi`, `from Bengaluru`, `under â‚¹8,000`, or
  `Delhi to anywhere under â‚¹10,000`. A small deterministic grammar extracts
  budgets and origin intent; city aliases and airport matching use the existing
  server directory. This is not an AI service or an unrestricted language model.
- Inspect the visible filter chips to see what was understood. Remove one chip
  or clear the scope. Exact origin/destination, swap, carrier, numeric budget and
  collection-state controls are available in Filters.
- With fares opens by default, ranked by lowest recorded quote. Saved shows the
  same local identities used by the research basket. All airport pairs exposes
  unpriced candidates without implying service or assigning zero fares.
- Cards emphasize cities, direction and lowest observed price. Median ranking
  displays the median separately. Select up to three cards; the floating bar
  brings their comparison into view. Comparison retains one observation date,
  lead time, carrier filter and data mode.
- Open a card for a dated five-window fare strip. Window selection loads its
  exact canonical offers, including availability states and comparison warnings.
  Show five offers initially and reveal more in increments of twenty. Source,
  timestamp, baggage, fare family and payment/refund terms are disclosed within
  each offer. Unknown terms remain unknown.

The fare strip compares different departure dates observed on the same day;
it does not forecast prices or pool booking horizons. The label Booked ahead
means the interval from the observation date to departure, not from today.

## Secondary tools

Research tools exposes one workflow at a time:

| Tool | Purpose | URL network value |
| --- | --- | --- |
| Explore routes | Cards, quick intent, saving, comparison and offer inspection | `domestic` or default |
| Exact fare search & baskets | Pinned historical scope, T+21, source filters, sequential basket, plans and detailed CSV | `search` |
| Research index table | Original five-route median/index analysis and research map | `sample` |
| Full airport catalogue | Complete candidate table, collection gaps and full export | `catalogue` |

Old explicit `network=domestic` links open the new explorer and preserve their
`domestic_` filters. Legacy `finder_` links without an explicit network still
open the research table. Explorer state uses `domestic_` parameters and
`explore_horizon`; research index controls retain their existing URL parameters.
Command navigation opens the primary explorer. Research tools dismisses on
Escape or an outside pointer; dialogs retain focus restoration and trapping.

The research map stays mounted and is hidden outside the index-table workflow.
No second GPU renderer or visual dependency was added. Primary interactions
remain stationary; the new visuals are CSS and existing SVG icons.

## Integrity and verification

The explorer uses existing read-only APIs. It never starts collection, changes
the canonical model, alters observations or changes the index methodology.
Search responses are keyed to their scope; aborted or older requests cannot
place old prices under new filters. Inspection uses the row's pinned snapshot;
booking-window changes hide stale offers while the next response loads. Partial
window failures are labeled unavailable. Missing current quotes never use older
prices. Exports contain the complete filtered result, not just the current page.

`check:explorer-unit` checks the deterministic query grammar. `check:explorer`
uses the disposable fixture API for default hierarchy, first-screen results,
queries/budgets, saves and reloads, comparison limits/dock, window/offer details,
explicit missing outcomes, full exports of 13,340 pairs, paging, errors/retry,
research-tool access and automated WCAG/mobile scans at 320â€“1440px. Existing
finder, catalogue and exact-search browser suites continue through their new
explicit entry points. Screenshots are ignored under `.preview/explorer/`.
Automated scans do not replace physical-device and screen-reader review.

Verification completed on 30 October: production build, 74 isolated backend
tests, 17 frontend engine checks and all five relevant browser suites pass.
A separate read-only live preview displayed ten priced directions, inspected
BLR-DEL and captured desktop/mobile views without changing the 8,171-row store.
The existing large graphics/chart chunk advisories and TestClient dependency
deprecation remain. Actual screen-reader and physical-device use are unmeasured.
