# Decisions

## ADR-029 - Cinematic departure film (6 October 2026)

The user requests a substantially more complex and longer opening. Replace
ADR-028's immediately dismissed CSS study with a 9.4-second active-time film:
ignition, acceleration, atmospheric ascent, calibrated India and the signature.
`DepartureCinema.ts` uses perspective projection and cached light sprites,
soft cached cloud volumes, a curved atmospheric limb, a rising light thread,
the shared reference outline, optical rings and configured API connections.
Canvas 2D starts immediately without waiting for the dashboard's lazy WebGL module;
there is no new dependency, downloaded texture, aircraft model or WebGL context.
The atmosphere/airfield are illustrative, not live flight/terrain information.
Unavailable route connections are dashed; there are no fabricated route/price data.

The film clock is separate from actual data/graphics readiness. Its chapter rail
shows film progression, not fabricated loading percentages. A ready workspace
waits for the requested film before an 850ms curtain/fade handoff. Enter workspace
and Escape bypass at any time. Errors reveal actionable dashboard states. Reduced
motion/site pause or unavailable Canvas bypass the duration and show a static
signature. Local pause and hidden-document suspension preserve active time;
resize preserves the shot. A 22-second wall limit applies to pending services;
the existing request timeout normally reveals retry controls at 20 seconds.
It does not override an intentional local pause after the workspace is ready.

Cap draws at 60fps and pixel ratio at 1.5. Preserve fractional frame intervals on
high-refresh displays and force the exact terminal frame before releasing RAF.
After the first successful frame,
temporarily pause the covered dashboard GPU; restore the user's existing pause
preference at handoff without writing a new preference. Cache four feathered cloud sprites,
light and haze textures; reuse the reference Path2D. React updates only chapter
boundaries. Cancel RAF, resize/visibility subscriptions and canvas buffers on
unmount. Keep inert background, focus/scroll cleanup, refresh behavior and real
data contracts. Add film pixel/clock/lifecycle/mobile/fallback checks and review
actual staged captures, while retaining accessibility and dashboard regressions.

## ADR-028 - Dedicated aviation loading screen (6 October 2026)

The requested opening is a fullscreen bootstrap screen before the dashboard,
superseding ADR-027's automatic in-page entrance. `DepartureLoader` renders a
midnight runway, warm-white moving lights, an SVG flight thread and the Aerostat
wordmark using CSS/SVG, without waiting for WebGL or adding a renderer/dependency.
Readiness labels reflect the initial dashboard request and scene initialization;
there is no synthetic percentage or minimum hold. Once ready, a 420ms opacity
handoff reveals the completed scene. API errors reveal existing actionable errors.
Enter workspace/Escape bypass immediately; a 12-second upper bound also releases
the screen if services or graphics stall. Pending content remains truthful.

The covered shell is inert and hidden from assistive technology. Focus starts on
Enter workspace and returns to main after exit. Body scrolling is restored on
unmount. Local pause, saved site pause and reduced motion govern decorative motion;
reduced motion removes the exit transition. Boot occurs once per page load across
all direct links; later refresh/filter/navigation changes do not reopen it.
2D preference and WebGL failure count as scene readiness. The previous GPU sequence
remains an explicit Replay scene study, with automatic startup disabled. Existing
geography, layouts, observations, API and calculations remain unchanged.

## ADR-027 - Night departure opening (6 October 2026)

Extend the existing Stratosphere stage with a 3.2-second active-time opening:
perspective runway lights, a lifting luminous thread, reference coastline/surface,
airport markers and route handoff. Preserve the layout and immediate research
values. Run automatically once per tab session on Overview; direct links to other
views open their requested composition. Replay is explicit and Skip remains a
44px keyboard-accessible action. Removing focused Skip restores focus to Reset
view; other focused controls retain focus.

`NightDeparture.ts` uses a procedural perspective floor, one instanced draw for
80 white-core lights, and one reusable strip sampled along an available configured
route. The strip blends camera-relative runway coordinates into the existing
world-space route projected through the actual fitted camera/group matrix. This
keeps the same camera owner and avoids a reset at handoff. The runway is an artistic
setting, not a real airport model or live flight. No route thread is drawn without
an available fare; missing/pending data never delays the intro or invents a quote.

Keep localized halos and procedural reflections without a post-processing bloom
pipeline. The three opening draws become invisible after completion; geometry,
attributes and materials are reused for replay and released on disposal. Existing
atmospheric/floor studies blend back as the map resolves. Pointer/scroll influence
eases in at handoff; explicit orbit, selection, layers, reset, viewing-mode changes,
navigation and resize settle the opening. Global/local pause freeze active time;
reduced motion shows the completed static composition. Offscreen/hidden clocks
remain suspended. Session-storage failures are handled as optional persistence.

No dependency, renderer/context, backend, API, observation or index change. Add
isolated departure checks for visible runway pixels, configured routes, per-session
behavior, all-stage Skip, focus restoration, replay resource stability, responsive
targets, delayed/missing data, navigation and unavailable storage. Retain the
existing broader browser/accessibility, geometry and motion suites.

## ADR-026 - Cinematic opening, selection and live chapter transitions (6 October 2026)

Keep the existing Stratosphere composition, controls, exact research values and
reference geometry. Coordinate the opening through one GPU clock: trace and
separate coastal layers, form the metal surface under a traveling reflection,
introduce airport lights, then draw the configured connections. The sequence
settles in 3.4 animation seconds. Controls/data are usable immediately; explicit
orbit, perspective or layer actions finish the entrance rather than waiting.
Replay restores the Atlas perspective. Pause preserves the opening stage, while
reduced motion starts with a complete static composition.

Hover preserves the camera. A selected route supplies a small camera cue from
its calibrated endpoints, blended with the existing full-coast fitting. Airport
lighting, route emphasis, a one-off light passage and the actual fare inspector
respond together. Manual orbit/reset release the cue; a subsequent route choice
can engage it again. Unavailable routes retain their connection but omit foil
and traveling light, never implying an observed quote.

Navigation updates the DOM synchronously and retains the live GPU canvas rather
than freezing a full-page browser snapshot. `SceneTransition.ts` reuses one
framebuffer texture of the previous GPU composition for an 850ms directional
reveal. An interrupted reveal is captured as a composite before the next one.
No DOM text, fares or indices are stored in that texture. Pause/reduced motion,
offscreen/hidden navigation and viewport resizing skip or finish the reveal.
Resize releases the texture; disposal releases it and the shader/quad. Pixel
ratio caps are reevaluated on resize. Native snapshots remain for observation
tickets, with per-source ownership protecting cleanup during interrupted actions.

Add isolated browser checks for the ordered sequence, frozen/replayed stages,
immediate controls, stable hover, selection/manual camera behavior, rapid live
navigation and complete fitting at 320-1440px. Review actual desktop/mobile GPU
captures. No dependency, additional context, API or index changes are introduced.

## ADR-025 - Connection studies and contextual optical focus (6 October 2026)

Continue the chosen cinematic aviation identity without changing the established
layout, pages, filters, analytical marks or API. Replace repeated abstract route
braids with miniatures of the shared reference-derived India outline, layered
coastlines and the selected connection's calibrated endpoints. Reuse that study
in the real observation dialog. Each SVG owns its gradients. Missing fares have
no traveling signal; no prices, airport locations or routes are invented.

Hover and keyboard focus identify the route's two actual endpoints in the GPU
scene. Use one batched aperture draw plus membrane lighting driven by the same
smoothed focus strength and existing clock. This is illustrative focus feedback,
not traffic, weather, population or a quantitative heat map. Preserve full coast
fitting, reduced motion, pause and fallback controls. Dispose optical geometry
and materials through the existing renderer; add no dependency or GPU context.

Extend verification with actual paused-scene pixel comparisons, path/outline
checks, missing-fare handling, unique SVG IDs, offscreen suspension and accessible
mobile tickets. Run browser checks against a disposable demo fixture API on a
separate port. Its temporary SQLite store never touches research observations.

## ADR-024 - Stratosphere with Nocturnal India lighting (6 October 2026)

The user chose the recommended cinematic aerospace direction. Preserve the
existing Aerostat layout, page order, navigation, filters, analytical marks,
reference-shaped geography and API behavior. Give the complete interface a
midnight navy, brushed titanium, optical glass and warm airport-light identity.
`stratosphere.css` supplies the effective semantic palette and consistent
instrument surfaces across all five views, dialogs, controls and the SVG fallback.
Green/amber collection-status meanings remain distinct from decorative light.

`Atmosphere.ts` adds one inexpensive screen-space draw to the existing GPU
renderer. Atmospheric strata and a horizon rim share the existing clock,
pointer smoothing, chapter entry and pause/visibility gates. They illustrate
an atmosphere rather than encode weather, elevation or observations. Use fixed
display grain without texture downloads or another WebGL context. The reference
India membrane uses anisotropic metal, filtered brushing and gentler waves.
Warm washes align with the five calibrated configured airports; shared-texture
beacons identify actual airport locations, never live aircraft or population.

Route light, coverage lens/bands, process connector and supporting projected
optical bands share the same silver/amber material vocabulary. Heading threads
use flowing air curves rather than a disconnected foil plate. Keep research
numbers immediate and unchanged. New GPU resources are disposed alongside
existing geography/environment resources. Mobile contrast, full outline fitting,
motion preferences, focus, failure recovery and actual rendered pixels must be
verified with the read-only frontend checks. Physical-device performance still
requires separate measurement.

## ADR-023 - Cohesive optical motion and photographic materials (6 October 2026)

Finish the visual direction by connecting the existing interface and spatial
scenes through optical foil, graphite/silver materials and flowing light. Keep
ADR-022's page structure, functionality and real analytical marks intact.

Replace the washed-out room environment with a dark photographic studio and
high-dynamic-range strip reflections. The reference-shaped India surface forms
from masked particles, then settles into a waved metal membrane. Its coastline,
islands and separated contours remain completely fitted. Route ribbons follow
the existing actual connection curves; their widths encode no quantity.
`routeRibbon.ts` is reused for the conceptual methodology connector. Coverage
uses a physically transmissive lens, metallic bands and fine latitude guides.
The shared floor supplies restrained reflected light without extra GPU contexts.

Supporting Canvas 2D studies render shaded ribbon faces from projected normals;
headings use thin flowing threads. Both respond to pointer movement, retain
their pose/time on pause and suspend outside the viewport. Segmented controls
have a measured traveling selection highlight; reduced motion uses ordinary
selected buttons. Page-heading choreography is limited to page navigation.
Quote-ticket transitions keep the surrounding page stationary.

Share existing clocks, pause, reduced motion, visibility gates and resource
disposal. Batch route-light trails into one dynamic point buffer, alongside the
existing four coastal outline draws. Introduce no graphics dependency, source/API/index change or fabricated
fare. Keep DOM controls, exact values and static fallback independently usable.
Read-only checks and screenshots verify behavior and composition; they do not
substitute for physical-device GPU or screen-reader measurements.

## ADR-022 - Material and motion refinement without layout replacement (6 October 2026)

The user clarified that stronger visual ambition must preserve the website's
existing structure. Retain ADR-021's pages, composition, navigation, data controls
and analytical marks. Improve their materials and choreography: physical studio
reflections, GPU contours and coastline highlights, suspended route light,
distinct fitted camera perspectives and sculpted metallic bands in existing
spatial scenes. Do not reintroduce the rejected aircraft or volumetric fare bars.

Use a small projected Canvas 2D ribbon study inside existing supporting panels.
It creates no additional WebGL context or dependency, uses a capped pixel ratio
and 30fps clock, suspends outside the viewport/hidden document, preserves time
when paused and follows reduced motion. Decorative surfaces never encode
unobserved fares or geography. Batch shared geographic outline segments rather
than adding a draw call per island and layer. Preserve the independently verified
2D/3D reference contour, all real prices, separate horizons and failure recovery.

Add read-only visual lifecycle checks alongside existing integration, geometry
and spatial checks. Physical-device GPU performance still requires measurement.

## ADR-021 - Liquid atlas art direction (6 October 2026)

Supersede the aircraft/tiled-fare presentation in ADR-020 following user feedback.
Retain ambitious 3D with a continuous reflective India membrane, suspended route
strands and reversible contour depth. Reuse the reference geometry, physical
renderer, real API data and existing keyboard/2D fallback.

Bring the actual scoped index and route inspector into the main composition.
Reduce duplicate ornamental scenes and oversized repeated introductions. Keep
booking comparisons as flat measured bars, with no mark for missing fares.
Replace extended sticky travel with explicit Atlas / Connections / Depth views.
Use graphite, warm white and pale sage semantic tokens across all five views.

Fit complete geographic dimensions before placing the perspective within a
responsive content region; preserve the projection inverse for ray casting.
Maintain shared pause, reduced motion, visibility gating and resource disposal.
No collection, API, index calculation or stored observation changes.

## ADR-020 — Persistent spatial journey (6 October 2026)

Extend the existing Three.js renderer into one persistent world shared by all
five views. Navigation changes scenes and camera composition without replacing
the canvas or creating another WebGL context. The overview uses native scrolling
and optional chapter buttons to move from the reference-derived India network,
through a procedural aircraft, into five fare columns. Column heights encode
the returned horizon medians proportionally; missing values have no geometry.
The network's original contour is preserved when its chapter is displayed.

Use custom GPU shaders for particles, flowing ribbon highlights and the floor.
History's spatial trace uses published monthly values and breaks at missing
calendar months. Coverage nodes use route fare availability, which is labeled
separately from matched index coverage. The process sculpture remains conceptual.
Tables, charts and exact values remain the analytical interfaces.

Use native View Transitions as progressive enhancement for page changes and
route-to-ticket transformations. Native dialogs retain focus, Escape and instant
action handling. Unsupported browsers or disabled motion use ordinary updates.
Reduced motion removes extended scroll travel and allows explicit static chapter
selection. Share pause, visibility gates and disposal with the existing renderer.
Reuse instanced geometry and skip animation work for inactive scenes. No backend,
source adapter, API contract, stored observation or index-method change.

## ADR-019 — Cinematic presentation and reference-derived map (5 October 2026)

Follow the user's revised direction for substantially stronger visual motion
throughout the dark research workspace. Use procedural wire sculptures,
kinetic typography, dimensional fare columns, route portals and distinct
archive/quality/process compositions. Keep decorative visuals separate from
real data encodings and under one reduced-motion/site-pause preference. Reuse
Canvas 2D and CSS for supporting visuals rather than adding another graphics
dependency or WebGL context per panel. Retain API-backed tables, filters,
exports and quote inspection.

Trace the user's India reference into a common mainland contour and 14 island
polygons. Both SVG and Three.js use the same vectors. Calibrate frontend airport
projection positions without changing API coordinates. Keep hex footprints
inland and project all coastal/island vertices for camera fit. An independent
pixel fixture protects silhouette fidelity.

## ADR-001 — Common observation model

Every adapter produces `FlightObservation`; source fields stop at the adapter boundary.

## ADR-002 — Raw provenance

Store a raw payload when permitted, a parser version, and whether a record is demo data.

## ADR-003 — Missing is not zero

Use explicit states and nullable prices.

## ADR-004 — Separate horizons

Calculate T+1, T+7, T+15, T+30, and T+45 independently.

## ADR-005 — Portable first slice

Use SQLite locally and a deterministic demo adapter so the whole pipeline can run before live-source access is selected. Keep the storage interface simple enough to migrate to PostgreSQL.

## ADR-006 — Initial index

Display the median payable fare per route/horizon/day. Compute each route index as a geometric mean of matched source, airline, cabin, and fare-family price relatives against the route's first observed day. Combine available routes with declared equal weights. This is a prototype choice, not a claim to reproduce MoSPI's CPI method.

## ADR-007 — Custom dashboard

Use React, TypeScript, and custom CSS. Charts and route graphics must show the active filters and data mode.

## ADR-008 — Carrier visibility

Keep carrier code in each observation and expose the observed carrier set for each route and horizon. Allow a carrier-specific dashboard view using the same index calculation after filtering to that carrier. Label the default as all observed carriers, since one metasearch source cannot establish exhaustive airline coverage.

## ADR-009 — Historical reference snapshots

Store third-party historical snapshots in a separate reference database when their
collection timestamp, fare definition, or sampling design is insufficient for the
daily index. Preserve the source file hash and original rows; record rejected rows
with reasons. Do not invent an observation time to force date-only data into
`FlightObservation`. Importing a snapshot does not create a longitudinal series.

## ADR-010 — Hosted daily archive

Use a scheduled private GitHub Actions workflow for the small research grid so
collection does not depend on a personal computer being powered on. Commit one
compressed canonical observation archive per date to the private repository,
and restore it idempotently into local SQLite. Keep archived records separate
from the 2022 historical reference snapshot. Alert on missing cells or source
and parser failures rather than silently declaring a day complete.

## ADR-011 — Official historical airfare benchmark

Show MoSPI's All India Combined airfare item CPI as an external monthly benchmark, not as prior values or the baseline of the project's daily research index. Preserve the official API response, its source URL, item identity, and 2012 base year. Do not fill unpublished months or connect a future 2024-base series to the 2012-base series without an explicit linking method. Route, airline, and booking-horizon filters apply only to the research index.

## ADR-012 — Spark batch analytics over preserved archives

Use PySpark as an optional, reproducible batch analytics layer over the private dated canonical archives. Validate archive records before reading them with an explicit Spark schema. Produce partitioned Parquet observations, daily fare summaries, and collection-status summaries without changing source archives or the production index method. Refuse to overwrite a prior analytics output directory.

## ADR-013 — Collection recency in the dashboard

Report the latest collection attempt separately from the latest computable index date. If a newer attempt yields no comparable index point, keep the last measured index visible and show the failed attempt and statuses explicitly.

## ADR-014 ? Research workspace presentation

Use five focused React views with shared URL filters, a schematic route map, scoped CSV exports and accessible native dialogs. Keep the daily observed index and official monthly benchmark in separate views with independent ranges. Render measured points with straight segments and explicit calendar gaps. The redesign does not change index calculations, collection or storage.

## ADR-015 — Shared frontend system and mobile data access

Keep the existing React/TypeScript, CSS and ECharts architecture. Establish one
semantic token stylesheet for the forest/lime workspace, with explicit font
fallbacks, restrained surfaces and larger controls. Present the collection date
and active scope before metrics. Adapt the existing semantic route table into
labeled mobile rows so all research fields remain available. Use the native
dialog primitive for mobile navigation with explicit Tab cycling and focus
restoration. Add offline and render recovery without changing API contracts,
index methodology, source adapters or stored observations. Verify real API
workflows and controlled failures with read-only browser checks.

## ADR-016 — Analytical stage and ice-blue visual identity

Supersede the forest/lime presentation in ADR-015 with a full-width workspace,
horizontal masthead and ink/ice-blue/cobalt system. Combine the headline index,
actual trajectory and supporting metrics into one analytical stage, with a
contrasting schematic route panel. Use vertical fare columns for the five
booking horizons. Preserve all five views, their URL filters, exports and
observation inspection. Add current-data route previews on hover and focus.
Igloo Inc. supplies a visual quality reference; the research UI retains direct
data access, meaningful motion and reduced-motion behavior. No backend, source,
index or storage contract changes.

## ADR-017 — Interactive 3D motion with independent data access

Clarify the Igloo reference as sophisticated animation rather than a palette
reference. Add a dynamically imported Three.js network scene to the existing
React overview, with instanced beveled map tiles, staged assembly, progressively
drawn route arcs, symbolic flight markers, drag orbit, pointer/scroll response
and reversible layer separation. Keep all observations, filters and index
logic unchanged. Clearly label the artistic surface and symbolic movement.
Use DOM buttons for keyboard-accessible route selection and the existing SVG
map when WebGL2 is unavailable, lost or explicitly disabled. Respect reduced
motion; provide pause/replay and retain viewing preferences across filters.
Stop rendering while hidden, offscreen or paused and release GPU resources
when leaving the scene. Verify real rendering and failure paths in a separate
read-only motion suite; physical-device performance remains unmeasured.

## ADR-018 — Dark workspace and coordinated motion

Use graphite semantic surfaces, cool white text, pale-blue accents and a
separate amber historical benchmark. Apply the theme to all five views,
native controls, dialogs, charts, SVG and physical 3D lighting. Share one
session pause/device reduced-motion preference across CSS, Web Animations,
ECharts and WebGL. Use finite viewport reveals, spatial dialog entrances,
animated graphic construction and FLIP table reordering without delaying
interaction or tweening displayed research values.

Share the SVG/WebGL outline, extend Gujarat/Kutch's western features, tile the
full bounds and add a continuous coastal shell. Project the outline to fit
the camera at every size. Preserve the map's GPU resources and camera through
filter requests, hide mismatched data, and update only the route layer when
responses arrive. Preserve loading height and keyboard focus. Precompile
materials asynchronously and fix 60Hz scheduling rather than assuming a
device's smoothness from headless software rendering. Backend, source,
observation and methodology contracts remain unchanged.
