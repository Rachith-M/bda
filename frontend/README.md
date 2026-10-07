# Aerostat frontend

Custom React + TypeScript + ECharts + Three.js workspace. Requires Node 22.12+ and the existing FastAPI service.

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. The API defaults to http://127.0.0.1:8000; override with `VITE_API_BASE_URL` in local environment configuration when necessary.

## Workspace

- Overview: measured index, coverage, booking windows and interactive route schematic.
- Route explorer: search, sort, CSV export and underlying fare observations.
- Historical benchmark: official monthly CPI, custom dates, zoom and exact monthly values.
- Data quality: matched coverage, collection outcomes and source limitations.
- Methodology: index construction and interpretation.

Use Ctrl+K (Cmd+K on macOS) for quick navigation. Escape closes dialogs. Filters persist in the URL. CSV files contain scope and data-mode fields; official history is exported independently. Missing observations stay missing.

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
a reference-shaped India reveal and a staggered wordmark. Canvas starts immediately
and uses cached procedural sprites, a 60fps ceiling and 1.5 pixel-ratio cap.
The chapter rail measures the film; separate labels show real request/scene
readiness. Ready content waits for the film, then enters through an 850ms curtain.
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
850ms transition reuses one framebuffer texture containing only the prior GPU
composition. Interrupted transitions capture their current composite. Offscreen,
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
```

Run browser checks against the disposable demo fixture, separate from the normal
website and research database. From the repository root in one terminal:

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
March–May 2020 missing history, June 2020's published value, custom-range
validation, 320/360/390/430/768/1024/1280/1440px layouts, axe WCAG A/AA checks,
mobile focus cycling, skip-link routing, command keyboard controls, offline
recovery, and empty/error states. They do not replace manual screen-reader or
physical-device testing.

`check:motion` verifies real WebGL, canvas/site pause, responsive camera fitting,
scope changes, context loss, portal dialogs and reduced motion. Headless testing
uses software WebGL and does not measure physical GPU performance.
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

Production build retains lazy Three.js and ECharts size advisories (approximately
629 kB/162 kB gzip and 502 kB/171 kB gzip). Physical-device performance and hosted
Core Web Vitals remain unmeasured.
