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

## Workspace

Routes now starts with the [simple explorer](../docs/ROUTE_EXPERIENCE.md): one
intent field (`Delhi to anywhere under â‚¹10,000`), priced cards, shared saves,
three-way comparison and five-window offer inspection. Direct route links skip
the cinematic loader. Research tools exposes the existing exact search/basket,
index table and complete airport catalogue independently. Their deep links are
`?network=search#routes`, `?network=sample#routes` and
`?network=catalogue#routes`; `?network=domestic#routes` opens the new explorer.
`check:explorer-unit` checks intent parsing and `check:explorer` covers the main
journey, errors, exports, keyboard, automated WCAG and responsive layouts on the
disposable fixture API. No collection or research-store write is performed.

The research index table retains its route finder above the spatial scene. Find a
directed connection (`Delhi to Mumbai`, `DEL-BOM`), use city aliases, browse from
or to an airport, set a maximum observed quote, filter missing/quoted routes,
save routes in this browser and compare up to three within the current scope.
Lowest quotes and route medians are separate values. Query filters survive in
the URL; Ctrl+K offers bounded route suggestions and a link into the full finder.
Results use 12-row pages; CSV export includes all matching routes. Optional
connection studies show at most six, and the map discloses its 24-route sample
when a larger network is present.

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

`npm run check:finder-unit` exercises the pure discovery engine (including a
1,000-route simulated set). `npm run check:finder` uses the disposable fixture
and a browser-only 306-route mock to verify pagination, full exports, focused
scene sampling, saved routes, URL recovery, comparison, keyboard and WCAG/mobile
behavior. It never writes synthetic records into a research store.

The crafted instrument environment uses local beveled geometry, filtered metal
finishes and contact footprints. The complete India atlas and instrument bed
fit responsively; connection inspection approaches the original route endpoints.
Route card/table hover and keyboard focus preview that connection without
changing scope or fetching data. Measured chart strokes reveal on viewport entry;
pause and inspection immediately expose the full line. Sound remains deferred.

`npm run check:instruments` uses the disposable fixture API on port 8001 and Vite
on 5174, alongside the existing browser/GPU checks. It verifies actual housing
pixels/disposal, linked preview without requests, exact values, eight widths,
persistent scene ownership and SVG trace/pause. Captures are ignored under
`.preview/instruments/`.

- Overview: measured index, coverage, booking windows and interactive route schematic.
- Route explorer: search, sort, CSV export and underlying fare observations.
- Historical benchmark: official monthly CPI, custom dates, zoom and exact monthly values.
- Data quality: matched coverage, collection outcomes and source limitations.
- Methodology: index construction and interpretation.

Use Ctrl+K (Cmd+K on macOS) for quick navigation. Escape closes dialogs. Filters persist in the URL. CSV files contain scope and data-mode fields; official history is exported independently. Missing observations stay missing.

The India atlas / Globe control changes geographic perspective while preserving
the domestic research scope. The globe draws only configured connections using
verified airport coordinates. International coverage is planned; it has no
collection/filter mode yet. See [geographic asset provenance](../docs/GLOBE_ASSETS.md).
Drag to orbit, use keyboard route buttons to focus, and use Reset to restore the
camera. Mobile airport leaders keep labels separate. The existing detailed India
outline remains the shared source for the atlas and 2D map.

Observation replay selects collected daily index records. Scrub dates or play
through them; the chart crosshair, date and primary index stay linked. Latest
fare records retain their own snapshot date because the API does not provide
historical route fares. Site pause, offscreen/hidden states and scope changes stop
autoplay; reduced motion still allows manual inspection. Quality buttons focus
route availability in the 3D lens independently of matched index coverage.
Methodology buttons highlight the corresponding conceptual pipeline station.

Desktop stages use HDR bright-light diffusion and a shared cloud atmosphere;
small stages and unsupported float color buffers retain direct rendering. The
loading film holds its atlas composition, then dissolves into the stationary
workspace. It allocates no GPU readback/screenshot projection. Sound stays deferred.

The dark [design system](../docs/FRONTEND_DESIGN_SYSTEM.md) uses the Stratosphere
identity: midnight navy, warm white, brushed titanium and amber airport light.
The primary index and current connection sit beside
a continuous reflective India surface. Atlas / Connections / Depth change its
perspective and contour layers. The former aircraft, hex tiles and sculpted fare
columns are removed; booking comparisons use flat actual-value bars.

SVG and WebGL share the supplied reference outline, including Gujarat, the
northeast and islands. One canvas persists across all five views and filters.
History follows the selected published interval with explicit gaps; quality and
methodology have related spatial scenes. Site pause, device reduced motion,
keyboard route buttons and the 2D/simple fallback preserve access.

The completed optical refinement preserves the existing page structure. Shared
atmospheric strata and a horizon rim connect all five GPU scenes. Anisotropic
titanium, filtered brushing, masked particle assembly, etched contours and
warm airport beacons enrich the India surface. Connections and Depth provide distinct
fitted perspectives. Thin physical foil follows actual route curves; widths
encode no quantitative value. Coverage has a transmissive lens and sculpted metal
bands; methodology uses the same foil vocabulary for its conceptual connector.
Route cards, satin controls, traveling selection highlights, desktop
airflow threads and shaded optical bands extend the treatment into existing
panels. Supporting art uses Canvas 2D with a 30fps/1.25 pixel-ratio cap and stops
when paused, offscreen or hidden. Reduced motion retains static art. Route-light
trails share one point buffer and coastal layers use four batched draws.
No additional graphics dependency or GPU context is introduced. Research values
never animate through invented intermediate values.

The fullscreen departure film appears on each page load while the initial data
request and spatial scene initialize. Five stages share 9.4 seconds of active time:
ignition, accelerating perspective runway lights, ascent through layered clouds,
a reference-shaped India reveal and a clock-coordinated wordmark. Canvas starts immediately
and uses cached procedural sprites, a 60fps ceiling and 1.5 pixel-ratio cap.
The chapter rail measures the film; separate labels show real request/scene
readiness. Ready content waits for the film, then enters through a 650ms dissolve.
Enter workspace/Escape bypass at any time. Request errors reveal retry controls;
a 22-second ceiling releases stalled services (the API request times out at 20s).
Reduced/site-paused motion or unavailable Canvas bypass the duration. Local pause,
hidden-document suspension and resize preserve active time; canvas resources and
listeners are disposed on exit. Filters, refresh and navigation never reopen it.

The optional Replay scene study shares one 3.2-second active-time sequence: a
perspective runway with white-core lights, a lifting thread that morphs into an
available configured connection, coastline/metal reveal and airport lights.
It runs only through explicit Replay on Overview, with Skip. All views start
complete. Explicit scene controls, selection, navigation,
viewing-mode changes and resize bypass the entrance; replay restores Atlas.
Reduced motion starts static. Missing/delayed quotes create no invented thread
or value and never gate completion. Three temporary draws use the existing GPU
context, reusable buffers, procedural reflections and localized halos.
Hover keeps the camera stable, while selection supplies a smoothly fitted camera
cue from the route endpoints. Dragging/resetting releases that cue. The real fare
inspector, endpoint light and connection emphasis respond together; unavailable
routes omit traveling light and foil. Values remain immediate.

Page navigation commits immediately and keeps the GPU world live. A directional
850ms transition alternates two linear targets containing the prior GPU
composition. Interrupted transitions capture their current composite without
reading the active render attachment or tone mapping the picture twice. Offscreen,
paused/reduced-motion navigation and resizing skip/finish the reveal; resize and
disposal release the texture. Observation tickets retain native shared transitions.

Tables become labeled mobile rows. Connection studies use the shared calibrated
India outline, layered coastlines and each route's actual endpoints. Hover or
keyboard focus illuminates those endpoints in the main scene through one batched
optical-aperture draw and a smoothly blended surface-light treatment. Quote
dialogs retain the same route miniature rather than introducing an aircraft.
Unavailable fares have a dashed connection without a traveling signal.
Studies suspend offscreen and follow site pause/reduced motion. Route cards open real quote dialogs with
progressively enhanced ticket transitions. Mobile navigation traps focus and
restores its trigger on Escape; quick find supports arrow keys. Network, offline,
empty and partial states retain scope and explain recovery.

## Checks

```powershell
npm run build
npm run check:browser
npm run check:motion
npm run check:geometry
npm run check:spatial
npm run check:visual
npm run check:connections
npm run check:choreography
npm run check:departure
npm run check:loader
npm run check:cinema
npm run check:observatory
```

Run browser checks against the disposable demo fixture, separate from the normal
research service. All browser/GPU check scripts now default to
`http://localhost:5174`; `APP_URL` can point at another isolated preview. Keep the
normal workspace on 5173 backed by its research API on 8000.
From the repository root in one terminal:

```powershell
.venv\Scripts\python.exe frontend/scripts/fixture-api.py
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

Checks cover navigation, active filters, sorting, focus restoration, CSV scope,
Marchâ€“May 2020 missing history, June 2020's published value, custom-range
validation, 320/360/390/430/768/1024/1280/1440px layouts, axe WCAG A/AA checks,
mobile focus cycling, skip-link routing, command keyboard controls, offline
recovery, and empty/error states. They do not replace manual screen-reader or
physical-device testing.

`check:motion` verifies real WebGL, canvas/site pause, responsive camera fitting,
scope changes, context loss, portal dialogs and reduced motion. Headless testing
can use native graphics or software fallback; this interaction suite does not
measure sustained physical-device performance.
`check:geometry` requires no API or browser: it compares the traced contour with
an independent pixel silhouette fixture and verifies island/airport placement.
`check:spatial` verifies the continuous surface and real primary index,
perspective/layer separation, persistent five-view canvas, published intervals,
quote inspection, missing-fare marks and mobile component separation.
`check:visual` verifies actual GPU pixels animate, freeze on site pause and resume,
visible supporting studies, the retained GPU canvas, selection-highlight alignment, offscreen suspension,
reduced motion and mobile fitting.
`check:connections` checks focused GPU pixels, accurate shared miniatures,
distinct connection paths, unique SVG IDs, offscreen suspension, quote-dialog
focus restoration, responsive sizing and unavailable fares.
`check:choreography` checks the ordered explicit replay, pause/replay, immediately usable
controls, stable hover, selection/manual camera behavior, live/rapid navigation
and complete selected-route fitting at 320-1440px under reduced motion.
`check:departure` checks actual runway pixels, an available configured route,
settled startup, keyboard Skip and all-stage exits, stable replay GPU
resources, navigation, mobile targets, reduced motion, delayed/missing data and
unavailable storage.

`check:loader` checks the fullscreen loading screen, independent data/graphics
readiness, keyboard/ESC/focus, WCAG audit, pause, responsive targets, reduced
motion, errors and slow-service release against the isolated fixture preview.

`check:cinema` samples five distinct actual rendered stages, frozen pixels, active
clock/resize/hidden-document behavior, desktop/mobile framing, reduced motion,
Canvas-unavailable recovery, disposal and the covered GPU pause/resume handoff.

`check:observatory` verifies the retained GPU workspace across startup, geographic globe,
shared context/resource reuse, perspective wipes, actual paused keyboard-focus
pixels and geographic endpoints, configured routes, local pause, dated replay,
honest latest fares, method/coverage inspection, narrow-screen label separation,
seven-width fitting and 2D fallback. Its screenshots are in ignored `.preview`.

`check:stability` runs against a **Vite dev server** (not the production preview).
It serves a blank test document and imports the actual surface/optics modules,
without mounting the application or requesting the API. Twelve fixed-time GPU
frames under fractional camera-relative motion measure interior pinpoint noise
and temporal fine-detail variation. It also checks actual contour positions
through the depth range, particle retirement and retained formation choreography.
This regression catches the old persistent glitter/intersecting contour layers;
it does not certify every graphics driver or physical-device frame rate.

`check:route-lighting` also requires a **Vite dev server**, and mounts an isolated
document without API requests. It measures actual route continuity, stable light
response, seamless passage across endpoint wrap and static dashed unavailable
connections in desktop HDR/mobile direct rendering. The default explicitly uses
SwiftShader. Set `$env:GPU_MODE = "hardware"` to test the native backend; results
print its renderer string. Other suites allow software fallback and may use the
native GPU when one is available. None measures sustained physical-device FPS.

Production build retains lazy Three.js and ECharts size advisories (approximately
734 kB/199.4 kB gzip and 519 kB/176.5 kB gzip). The main entry is approximately
341 kB/106.4 kB gzip. Physical-device performance and hosted
Core Web Vitals remain unmeasured.

`check:archive` checks exact published-month values, keyboard/year inspection,
actual paused GPU changes, excluded-date reset, reduced motion, and fitted method
compositions with non-overlapping notes/controls at seven widths.

`check:portrait` checks actual paused GPU inspection pixels, unchanged scope/fare,
configured-route cycling, original airport identities, endpoint/arc fitting and
control separation at eight widths, Escape/focus, reduced motion and exact dated
archive approach. It uses the disposable fixture and stores captures under
ignored `.preview/oryzo-pass`. `check:performance` also samples portrait/archive
inspection and all narrow-screen chapters. See `docs/ORYZO_VISUAL_STUDIES_2026-10-09.md`.

`check:atmosphere` requires Vite dev. It renders the actual atmospheric module
without the application or API, measures adjacent-pixel gradients at four clocks
on desktop/mobile, and verifies texture disposal. Native is the default;
`GPU_MODE=software` explicitly forces SwiftShader.

`check:performance` uses the application and disposable fixture. It samples actual
draw-counter changes for ten seconds per scene after warm-up, including the globe,
and records interval percentiles, long tasks and renderer/resource diagnostics in
ignored `.preview/final-review/performance.json`. Mobile widths are emulated on the
same GPU, not physical-phone measurements. It also captures all five compositions.
