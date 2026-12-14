# Aerostat frontend

Custom React + TypeScript + ECharts + Three.js workspace. Viewing the compiled
dashboard needs Python and the existing FastAPI service. Development requires
Node 22.12+; its packages are restored automatically when needed.

```powershell
cd frontend
.\run.cmd
# For editing with live reload:
# .\run.cmd dev
```

Open http://localhost:5173. The API defaults to http://127.0.0.1:8000; override with `VITE_API_BASE_URL` in local environment configuration when necessary.
That address is baked into the compiled build; rebuild after changing it.
See [lean startup and cleanup](../docs/WORKSPACE_SIZE.md).

## The flight

Overview is one scroll through five chapters drawn by a single Three.js scene:
airliner, routes, index, booking windows and the MoSPI series since 2014. The code is
in `src/world/`; [the interface system](../docs/FRONTEND_DESIGN_SYSTEM.md) has the
rules and [the architecture notes](../docs/ARCHITECTURE.md) list the modules. The
interface also works without WebGL and with motion paused.

## Finding fares

Routes now starts with the [simple explorer](../docs/ROUTE_EXPERIENCE.md): one
intent field (`Delhi to anywhere under ₹10,000`), priced cards, shared saves,
three-way comparison and five-window offer inspection. Research tools exposes the existing exact search/basket,
index table and complete airport catalogue independently. Their deep links are
`?network=search#routes`, `?network=sample#routes` and
`?network=catalogue#routes`; `?network=domestic#routes` opens the new explorer.
`check:explorer-unit` checks intent parsing and `check:explorer` covers the main
journey, errors, exports, keyboard, automated WCAG and responsive layouts on the
disposable fixture API. No collection or research-store write is performed.

The research index table has its own route finder. Find a
directed connection (`Delhi to Mumbai`, `DEL-BOM`), use city aliases, browse from
or to an airport, set a maximum observed quote, filter missing/quoted routes,
save routes in this browser and compare up to three within the current scope.
Lowest quotes and route medians are separate values. Query filters survive in
the URL; Ctrl+K offers bounded route suggestions and a link into the full finder.
Results use 12-row pages; CSV export includes all matching routes. 

Research tools also has the Full airport catalogue (`?network=catalogue#routes`). Its pinned
116-airport directory generates 13,340 directed candidate pairs and uses API
paging rather than shipping/rendering the entire network. It includes both
directions, city aliases, carrier/budget/availability filters, saved pairs,
three-pair comparison and full filtered CSV exports. Quotes and detail records
share a pinned observation date and booking horizon. Uncollected candidates
remain explicitly unpriced and do not assert a nonstop service exists. The
research route selector, graphics and index remain the fixed sample; the
catalogue has its own origin/destination and carrier controls and shares the
global booking horizon. See [expansion notes](../docs/DOMESTIC_EXPANSION.md).

`npm run check:domestic` verifies the complete candidate count, API paging and
search strategies, reversed pairs, URL recovery, saving, comparison, exports,
failure handling and responsive/WCAG checks on the temporary fixture API. It
does not collect live fares. The budgeted national acquisition CLI and hosted
workflow are separate from interactive search; searching never scrapes a site.

## Checks

```powershell
npm run build
npm run check:finder-unit
npm run check:fare-search-unit
npm run check:explorer-unit
npm run check:ui
npm run check:explorer
npm run check:finder
npm run check:domestic
npm run check:fare-search
```

Run browser checks against the disposable demo fixture, separate from the normal
research service. All browser/GPU check scripts now default to
`http://localhost:5174`; `APP_URL` can point at another isolated preview. Keep the
normal workspace on 5173 backed by its research API on 8000.
From the repository root in one terminal:

```powershell
.run\runtime-py312\Scripts\python.exe frontend/scripts/fixture-api.py
```

From `frontend/` in a second terminal:

```powershell
$env:VITE_API_BASE_URL = "http://127.0.0.1:8001"
npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

In the check terminal, also set:

```powershell
$env:APP_URL = "http://localhost:5174"
$env:API_URL = "http://127.0.0.1:8001"
```

The fixture uses the existing deterministic demo adapter in a temporary SQLite
store, removed on normal shutdown. It never collects or writes research data.
Failure states use browser request interception. Run GPU suites sequentially.
Installed Chrome/Edge/Chromium is detected; set `BROWSER_PATH` when needed.
Screenshots are saved to the ignored `.preview/` directory.

These do not replace manual screen-reader or physical-device testing.
