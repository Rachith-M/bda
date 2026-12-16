# Architecture

Local viewing defaults to the compiled Vite bundle served by Python's standard
HTTP server on port 5173, alongside the existing API on port 8000. The frontend
launcher installs Node packages only when rebuilding or developing; the API
launcher reuses a healthy minimal Python environment. Collection and Spark
extras remain optional. This local runtime change does not alter the data
pipeline or hosted infrastructure. See ADR-042 and `WORKSPACE_SIZE.md`.

`RouteWorkspace` now presents one route workflow at a time. Its default
`RouteExperience` uses existing domestic/search APIs for intent filters, priced
cards, shared saves, comparison and snapshot-pinned offer/window inspection.
Research tools selects the existing `FlightSearch`, `RouteExplorer`, or full
`DomesticExplorer`. It does not stack them or start collection. The spatial
renderer stays mounted but is hidden outside the research-index workflow.
Direct route entry skips the cinematic loader. See ADR-041 and
`ROUTE_EXPERIENCE.md`; source, observation and index pipelines remain unchanged.

`app.search` adds an exact read-only search over the canonical store, exposed by
`/api/search/config` and `/api/search/quotes`. `FlightSearch.tsx` reuses the
domestic airport directory and the finder's saved-route identities, pins one
observation date/horizon per basket and reports each route independently.
Downloaded `CollectionPlan` JSON can be run through `python -m app.search` using
the existing authorized AeronPay adapter, with bounded sequential execution.
The browser cannot start a scraper. T+21 is separate from the unchanged index
grid. See `ROUTE_SEARCH_STRATEGY.md` and ADR-040 for scope and limitations.

The pipeline is source adapter → raw observation → canonical `FlightObservation` → validation → deduplication → store → matched representative fares → route indices → aggregate index → API/dashboard.

Source adapters implement one interface and never expose source-specific fields to the index module. The prototype uses a deterministic demo adapter. Live airline and OTA adapters will live under `app/scrapers/airlines/` and `app/scrapers/otas/`.

The prototype stores observations in SQLite for a portable local demo. PostgreSQL is the intended multi-user store; historical exports may use Parquet and DuckDB when volume warrants it. The UI is a custom React/TypeScript application, with Python/FastAPI serving data.

Third-party historical reference snapshots with insufficient timestamp precision
are kept in `data/historical-reference.sqlite3`, outside the canonical index store.
The source file and unmodified row payloads are retained locally for audit.

For unattended collection, a private GitHub Actions runner creates a temporary
SQLite store, runs the existing Google Flights adapter, and exports dated gzip
JSON Lines files containing canonical observations. The private repository is
the durable archive. `app.archive import` restores those observations into a
local SQLite store without changing the index pipeline.
The hosted runner restores committed archives into its temporary store before
collecting, so a same-day rerun keeps existing observations and skips route and
horizon cells that already have a live quote.
The default daily archive check requires a live quote in each configured cell.
The scheduled workflow opts into `--allow-missing` to report archived,
fully-attempted MISSING/SOLD_OUT gaps as PARTIAL warnings when some live fares
exist. Source/access/parser/validation failures, unattempted cells, no live
coverage and pipeline/archive-save errors still fail. The Indian observation
day is pinned before requests; a private artifact retains an export if Git save
fails. This operational policy does not certify complete research coverage.
The hosted collector opts into `--retry-missing`: one delayed recovery pass for
MISSING cells, with at most two attempts per cell/date including restored attempts.
It never retries explicit access, source, parser or sold-out outcomes. A source
or parser failure suppresses the recovery pass; the two-consecutive-error stop
remains. Both attempts remain separate canonical records. The check appends a
per-cell outcome table to the Actions job summary before failing incomplete days.
Feature-branch pushes do not collect fares; pull requests run isolated backend
regression tests through `backend-tests.yml`.

The index calculation is independent of collection. A source outage cannot turn a missing price into a zero-priced ticket. Every displayed index must expose its reference date, coverage, and data mode.

The official MoSPI airfare CPI benchmark is a separate read-only data path: a preserved item-index API response in `data/mospi-airfare-cpi-2012.json` is validated by `app.benchmark`, served by `/api/benchmark/mospi-airfare`, and charted independently. It never enters `FlightObservation`, the SQLite observation store, or the research index calculation.

`app.spark_analytics` reads validated, dated canonical archives as a separate batch path. It writes partitioned observation Parquet plus daily median-fare and status-count Parquet datasets. Those files are derived research output; the archives remain the durable source, and the daily index continues to use the documented matched-cell method. Spark does not infer missing prices or merge booking horizons.

The Insights page (`app.insights`) and the Query tab (`app.query`) read the live store and never write to it or to the index. The Query tab gives Spark SQL or SQLite the same four tables, built in memory from canonical observations (ADR-048).
The private repository's weekly Linux Actions job runs this batch and uploads the derived Parquet datasets as a short-lived artifact. It does not publish source archives or alter the collector's schedule.

`configs/routes.yaml` controls the initial route and horizon sample. `python -m app.collect` runs one demo batch for those combinations; `python -m app.seed_demo` creates a labeled historical demonstration series.

## Frontend workspace

### Current frontend structure (ADR-044, 14 December 2026)

Descriptions below of Atlas, Departure, Observatory, Globe, Instrument, Spatial,
Cinematic, LightStudy and RouteStudy modules are historical; those files are gone.
The data, search and catalogue descriptions still apply.

| Module | Role |
| --- | --- |
| `App.tsx` | Hash views, filters, requests, masthead, search and menu dialogs |
| `Sky.tsx` | Loads the scene on demand, passes it data, sets `html[data-gl]` |
| `Flight.tsx` | The five overview chapters; maps native scroll to a chapter value |
| `world/World.ts` | Renderer, morphing grains, route and index lines, clouds, bloom, quality |
| `world/shapes.ts` | Turns API rows into grain positions and shared chart scales |
| `world/poses.ts` | Camera, light and cloud settings per chapter and page, wide and upright |
| `world/shaders.ts`, `world/noise.ts` | GLSL and the generated cloud noise volume |
| `aero.css`, `tools.css` | Tokens, shell and flight; working surfaces |

`World` never fetches data. DOM labels follow its projected anchors each frame
without React renders. Resolution drops, never content, when frames run long.

### Earlier notes

Nationwide discovery is a parallel metadata/query path: pinned OurAirports CSV
selection → `configs/domestic-airports.json` → `app.domestic` → paginated
`/api/domestic/config` and `/api/domestic/routes` → explorer and Full airport catalogue.
Every distinct directed pair is a candidate; metadata creates no observation.
`domestic_plan` prepares bounded search cells; `domestic_collect` executes the
existing adapter into the canonical store/archive. Pilot and national collectors
share a 50 application-search daily ceiling in a sequential, restored store.
National planning is suppressed by source errors and hosted discovery requires
an explicit manual workflow input. The fixed five-route aggregate
is unchanged. Optional Spark analytics now recognizes directory airport pairs
instead of rejecting every non-pilot route. Detailed scope and limitations are
in `DOMESTIC_EXPANSION.md`.

The Routes view presents its finder before the persistent spatial scene.
`routeDiscovery.ts` performs directed city/airport and airline search, alias
matching, origin/destination, quote budget, availability and saved-route
filtering. Results use 12-row pages; exports include the full filtered set.
Finder parameters use a `finder_` URL prefix, alongside the existing research
scope. Saved route identities stay in optional browser localStorage; up to
three routes can be compared within the current snapshot and scope.

Dashboard route rows include a derived `lowest_fare`, computed from the same
latest-per-offer LIVE sample as the displayed median. The lowest quote is
separate from the median and matched index. It is null when unavailable.
The canonical observation model and index formula are unchanged.
The network scene displays at most 24 route connections, including the focused
result; a visible caption identifies sampling when necessary. All routes remain
searchable. Visual route studies are optional and bounded to six per page.
No source collection or configuration expansion is part of this change.

`InstrumentEnvironment.ts` supplies locally authored recessed housings to the
existing shared scene. The atlas camera fits its bed and calibrated outline;
separated contours clear the lowered bed. `InstrumentMaterials.ts` applies
screen-filtered physical finishes to these housings and optical mounts. All
geometry/material/instancing ownership remains in the parent renderer's disposal
traversal. No new texture asset or rendering context is required.

App-owned route preview links pointer/keyboard interactions in `RouteExplorer`
to `AtlasExperience` without changing URL/API scope. Preview clears on view or
filter changes. `chartTrace.ts` reveals the plotted SVG series on first viewport
entry and releases its observers/animations with the chart. It changes neither
path coordinates nor displayed values; inspection and pause expose the complete
line immediately. Camera reveal and broad chapter lighting follow existing
scene-transition progress.

`RoutePortrait.ts` optionally fits the existing India route curve and endpoint
mounts into a responsive inspection composition. Local visual selection is
independent of API filters. `AtlasExperience` owns portrait/archival approach
controls; the persistent renderer owns the eased camera poses. `OpticalInstrument`
supplies locally generated physical detail to portraits, archive, coverage and
method stations. Parent scene traversal disposes their geometry and materials.
The geographic scene wipe can use a projected route focal point, with the same
ping-pong targets and GPU context. No backend, data model or index path changes.


Published-month inspection shares a selected date between `HistoricalBenchmark`,
`AtlasExperience` and the existing `SpatialWorld` archive. The shader cursor,
aperture, chart crosshair and table highlight reference the same actual published
month. Excluded selections clear when the interval changes; absent calendar
months remain gaps. A separate fitted camera region keeps all method stations
above their inspection controls on desktop and mobile.

Atmospheric clouds sample a locally generated 64-by-64 single-channel noise
texture with continuous cubic interpolation. Its lifetime follows the scene.
This avoids driver-dependent corner-hash seams without changing research data.

The React workspace has hash-addressable Overview, Route explorer, Historical benchmark, Data quality and Methodology views. Route, airline and horizon filters persist in query parameters. ECharts views are lazy-loaded. Shared fetch, date and CSV helpers live in `frontend/src/lib.ts`; source-specific data remains behind the existing API. Native dialogs provide focus management for quote inspection and quick navigation. Calendar gaps remain null rather than interpolated.

The shared interface tokens and responsive component styles live in
`frontend/src/design-system.css`. `BookingWindows.tsx` and `ResearchViews.tsx`
separate horizon comparisons, quality reporting and methodology from the app
shell. The same route table adapts into labeled mobile rows. Mobile navigation
uses the shared native dialog, with explicit keyboard focus cycling. Offline,
network, timeout and render failures have recovery UI. See
[the frontend design system](FRONTEND_DESIGN_SYSTEM.md) for presentation rules.

`AtlasExperience.tsx` presents the primary research index and current route
inspector inside the network composition. `Overview.tsx` provides the exact
trajectory, supporting metrics, independent booking-window comparisons and
route records below. Both network views share the same reference-derived India
outline from `indiaContours.ts` and `atlasGeometry.ts`.

`AtlasRenderer.ts` owns one dynamically loaded Three.js renderer across all five
views. `LiquidSurface.ts` builds a continuously subdivided physical membrane,
masked to the complete reference outline, with matching deformed coastal edges.
A shared GPU clock drives its normals, surface waves and fine contours.
Formation particles retire before the membrane settles. Screen-derivative
filtering suppresses unresolved engravings and foil/graticule detail; MSAA
alpha-to-coverage smooths the unchanged geographic mask. Contour underlays are
hidden when assembled and remain below the deformed rim in depth exploration.
Suspended route curves use current `RouteRow` data; highlights illustrate connections and
never claim to track aircraft. `RouteConnection.ts` renders each India connection
as a continuous antialiased screen-width strip, avoiding intersecting physical
tubes/foil and reflection-dependent hot spots. Endpoint fades keep flow and
trailing markers from jumping to the opposite city; unavailable paths stay
static and dashed. Globe arcs retain their own geographic coordinates.
Layer exploration separates a contour beneath the
surface. Responsive camera fitting measures the entire outline, fits dimensions,
and uses an off-center perspective projection to place it in a safe content
region. The inverse projection remains valid for pointer selection.

The previous aircraft, hex tiles and 3D fare columns are removed. Booking-window
comparisons use flat, accurately scaled bars; missing fares have no quantitative
mark. Atlas / Connections / Depth buttons select camera compositions without an
extended sticky scroll section. The 2D map and keyboard route buttons provide
independent access, including after WebGL failure.

`SpatialWorld.ts` supplies the published-history corridor, coverage observatory
and ring-based process scene in the same renderer. History follows the selected
published interval and preserves missing-month gaps. Coverage nodes indicate
observed route fare availability, separately from matched index coverage. The
process sculpture and surface motion are illustrative.

`motion.ts` shares device reduced motion and session pause across WebGL, CSS,
ECharts and Web Animations. `MotionSystem.tsx` coordinates viewport reveals,
navigation, coverage/bar entrances, accordion transitions and table reordering.
`CinematicUI.tsx` supplies kinetic headings and real-data route connections;
`liquid.css` defines their coherent composition. `FlightVisual.tsx` is retained
for the simplified non-WebGL presentation, with visibility and pause gating.
Inactive GPU groups skip animation work; document/viewport visibility suspend
rendering. Viewing-mode changes release geometry, materials, mask textures,
environment resources, observers and listeners. Filters retain the canvas while
hiding mismatched scope values and restore route focus without overriding a
user's later focus choice.

`transitions.ts` progressively enhances navigation and quote inspection with
native View Transitions. Snapshots do not delay fetching or replace native
dialog focus/Escape handling. Unsupported browsers use ordinary updates. The
backend, observation store, API contracts and index methodology are unchanged.

The material refinement in ADR-022 preserves this composition. Physical studio
reflections, GPU-etched surface contours, moving coastal light and route shaders
share the existing scene clock. Island/coastal outlines are batched into four
draws; masked surface flecks use one point buffer. `ribbonGeometry.ts` creates
smooth metal bands for the existing coverage, process and history scenes.
`LightStudy.tsx` adds decorative projected ribbon sculptures inside existing
benchmark, collection-outcome and formula panels using Canvas 2D, without another
GPU context. Its 30fps clock suspends outside the viewport and while hidden;
pause preserves its time, and reduced motion renders a static composition.
`premium.css` supplies optical detail and shared pointer lighting while retaining
the existing navigation, section order, chart marks, filters and dialogs.

ADR-023 connects those elements through optical materials and motion. The GPU
environment is now a procedural dark photographic studio with strip reflections.
The India membrane forms from geographic mask particles without changing the
contours. `routeRibbon.ts` builds a thin physical foil along the real connection
curves and the separately labeled conceptual process curve. Coverage adds a
transmissive lens and latitude guides; the common floor uses a caustic shader.
Fitting includes the surface's lower coastal edges as well as separated layers.
Route-light trails use one dynamic point buffer across actual connection curves,
replacing seven individual meshes per route. Shared geometry and materials are
disposed when route topology changes; no additional GPU context is introduced.

`LightStudy.tsx` projects shaded ribbon faces with normal-based lighting; heading
threads use the same geometry vocabulary. `useSiteMotion` measures segmented
control highlights through resize/class-state observers, retaining ordinary
selected buttons under reduced motion. `transitions.ts` distinguishes navigation
from ticket inspection so page-heading choreography does not move the background
while opening a quote. Controls remain immediate and all data paths unchanged.

ADR-024 applies the Stratosphere identity across the same composition.
`stratosphere.css` overrides the effective semantic palette and instrument
surfaces with midnight navy, titanium and warm airport light, including SVG
fallbacks and quote dialogs. `Atmosphere.ts` draws atmospheric strata and a
horizon rim in screen space using one plane in the existing renderer. Its
uniforms use the existing clock, smoothed pointer, entry state and chapter;
it inherits pause/reduced-motion and document/viewport suspension. Static grain
avoids downloads and frame-to-frame noise. The background does not encode
weather or other research values.

`LiquidSurface.ts` retains the reference mask and vertices, adding filtered
brushing, anisotropic metal and warm washes around calibrated configured airport
locations. Beacon sprites share one generated radial texture; route topology
changes dispose sprite materials, and renderer disposal releases the texture
and atmospheric geometry/material. Supporting Canvas studies use related
optical bands and thin airflow threads. Existing data, API and index paths
remain unchanged; no graphics dependency or additional GPU context is added.

The connection refinement in ADR-025 reuses the same geography in `RouteStudy.tsx`
for route cards and observation tickets. Each SVG has independent gradient IDs,
layered reference coastlines and its actual calibrated endpoint path; unavailable
fares omit the traveling highlight. Visibility, site pause and reduced motion
gate the animation. `RouteFocus.ts` batches two optical endpoint apertures into
one GPU draw in the persistent renderer. Its smoothed focus strength also drives
the membrane's endpoint lighting. Pending/empty route scopes clear focus without
retaining stale endpoints; all resources use the renderer's disposal traversal.
Browser suites can use `frontend/scripts/fixture-api.py`, which serves the existing
demo adapter in a disposable temporary store, leaving research databases untouched.

ADR-026 coordinates the existing GPU resources through the shared opening clock.
`LiquidSurface.ts` traces coastal layers and supplies a surface-reveal reflection;
`AtlasRenderer.ts` stages calibrated markers/curves and fits a camera cue derived
from the selected route. Hover does not steer the camera, and explicit orbit/reset
release the selection cue. `AtlasExperience.tsx` supplies cancellable heading and
inspector entrances without counting or interpolating research values.

`SceneTransition.ts` captures the previously rendered GPU composition into one
reused framebuffer texture after rendering and before buffer discard. A temporary
screen-space shader reveals the next chapter; rapid navigation captures the
current composite. Resize and renderer disposal release the texture. Normal
navigation in `transitions.ts` commits immediately so this scene stays live;
native ticket snapshots remain, with ownership-aware source-name cleanup.
No additional renderer, render loop or API path is created.

ADR-027 adds `NightDeparture.ts` inside that renderer: a procedural perspective
floor, 80 instanced lamp quads and a reusable light-thread strip. Its vertex shader
blends runway coordinates into a calibrated route projected through the current
camera and world matrix. Responsive full-coast fitting remains the sole camera
owner. The active-time opening clock coordinates runway lift, geographic reveal
and airport/route handoff, while the ordinary floor/particle study fades back in.
All three opening meshes stop drawing after completion and reuse their buffers
on Replay. Renderer disposal releases their geometries/materials. This sequence
is explicit Replay only following ADR-028; the map initializes complete.

ADR-028 adds `DepartureLoader.tsx` and CSS as a separate fullscreen bootstrap
surface. It renders before the lazy GPU module is available. `App` owns initial
data-request and scene readiness; `AtlasExperience.onSettled` accounts for rendered
3D, saved 2D and failed WebGL fallback. The loader uses actual readiness, exiting
on success, request error, Enter workspace/Escape or a 12-second upper bound.
There is no minimum delay or extra GPU context. The covered shell stays inert and
aria-hidden until exit, with main focus restoration and body scroll cleanup.
Later requests and navigation do not reopen bootstrap. APIs remain unchanged.

ADR-029 replaces that CSS study with `DepartureCinema.ts`, a procedural perspective
Canvas 2D film. Cached light/haze and four feathered cloud sprites provide depth;
the shared India Path2D and only configured API routes resolve into the signature.
The 9.4-second active film clock is separate from actual readiness. Local pause,
hidden-document events and resize preserve it; reduced/site-paused motion or
unavailable Canvas bypass the hold. Draws are capped at 60fps/1.5 DPR and React
updates at chapter boundaries. The dashboard GPU initializes its static frame,
then settles while covered; uncovering restores its original pause preference.
Disposal cancels RAF, subscriptions and buffers.
Ready content awaits the requested film and a 650ms opacity dissolve; Enter/Escape and
errors bypass. Pending services have a 22-second upper bound, while the existing
20-second request timeout reveals retry controls. Intentional pause after ready
has no deadline. No dependency, extra WebGL context, API or research-store change.

ADR-030 adds an optional HDR diffusion pass inside the existing renderer.
`OpticalPass.ts` owns three render targets and its fullscreen geometry/materials;
the direct path remains for small stages and unsupported float color buffers.
The compact methodology instrument also uses this direct lighting path; its
geometry retains the same materials and the other desktop scenes retain diffusion.
`SceneTransition.ts` now alternates two linear targets to capture interrupted
chapter wipes without framebuffer feedback or repeated display transforms.
The renderer's draw-call accounting includes the entire pass chain.

ADR-035 retires the temporary GPU-to-film snapshot projection. The canvas can
sit mostly below the fold on short windows; flying its image toward that location
introduced an unrelated movement. The film now holds its reference-shaped atlas
and dissolves into the stationary, already-settled workspace. No GPU readback or
temporary workspace picture is allocated. Covered GPU pause remains controlled
by `AtlasExperience`; it restores the original viewing preference on uncovering.
`cinemaPresentation` drives caption/wordmark opacity from the film's active clock,
including pause, hidden state and resize. Layout anchors remain constant.

`GlobalNetwork.ts` shares the atlas world, camera, interaction loop and renderer.
Its public-domain land mask and five verified airport positions are bundled in
`globeGeography.ts` with provenance in `GLOBE_ASSETS.md`. Current API route rows
provide route identity/availability; spherical interpolation provides their
geographic curves. No international collection or new data contract is created.
The detailed India model remains independent. Globe picking checks Earth
occlusion; mobile labels separate positions with leaders to their real anchors.
Perspective switches reuse the existing scene wipe. Endpoint apertures sit
tangent to the globe at the configured airport positions and share the route
focus easing. The same stopped GPU clock freezes bead positions on pause.

`App` owns a selected observation date plus coverage/method inspection state.
`ObservationPlayback` selects existing trend records; `TrendChart` merges a
crosshair update without reinitializing the chart for each date. Latest fare
records are never rewritten as historical values. `SpatialWorld` uses actual
route availability for coverage focus and conceptual method stations for stage
focus. All overlays retain DOM controls and existing tables/2D alternatives.
