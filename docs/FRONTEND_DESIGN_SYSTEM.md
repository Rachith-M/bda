# Aerostat interface system

## Stratosphere direction (6 October 2026)

The effective identity is cinematic aerospace with Nocturnal India lighting:
midnight navy, brushed titanium, optical glass, warm white and amber airport
beacons. Keep the existing layout and five-view information architecture.
`stratosphere.css` follows the earlier material layers and supplies the active
semantic tokens: background `#080d18`, surface `#101927`, raised `#182435`, text
`#f3f1e9`, secondary `#b7c3d3`, muted `#a0aec0`, border `#344359`, accent
`#d8e4ef` and decorative airport light `#efc58d`. Semantic success remains green,
with amber warning and soft red error states. Decorative airport light does not
indicate collection coverage or live flight positions.

One screen-space atmospheric plane provides a shared horizon and slowly flowing
strata across all GPU chapters. Fine static grain prevents color banding.
The geographical membrane uses anisotropic titanium, filtered brushing, gentle
waves and warm local illumination at configured airport coordinates. An airport
beacon uses a shared generated texture, avoiding additional external assets.
The reference contour, islands and coordinate calibration remain unchanged.

Coverage, methodology, history, route foil and projected support studies use
the same material/light vocabulary. Heading air threads occupy the existing
desktop editorial space. Controls, tables and dialogs retain their original
structure with consistent navy instrument surfaces; the SVG/simple fallback
uses the same palette. All decorative motion uses existing pause, reduced
motion and visibility gates. These surfaces encode no fabricated observations.

## Liquid atlas direction (6 October 2026)

The primary composition combines a continuous reflective India surface, the
actual scoped research index, suspended route strands and a current connection
inspector. The route explorer uses the same surface. This supersedes the former
aircraft, hex tiles, fare sculptures and repeated wire illustrations.

The surface matches the supplied reference: 538 mainland vertices and 14 island
polygons, 669 vertices in total. Both SVG and WebGL use those same coordinates;
airports have frontend-only calibration. The independent silhouette fixture
retains 99.21% overlap. Surface waves and fine contour shading are artistic,
not elevation data; highlights do not represent live flights.

`LiquidSurface.ts` supplies a 22,801-vertex physical membrane, alpha masked to the
reference, and matching deformed coastal edges. Caps are supplied by the membrane
to prevent intersecting coarse triangles. A shared clock controls wave position
and normals. Environment reflections, directional lighting and clearcoat give
it depth without exaggerated extrusion. Layer exploration reveals a fine contour
beneath the surface. Atlas, Connections and Depth provide explicit perspectives;
there is no extended sticky scroll section.

One GPU canvas remains mounted across all five views and filters. Other views
have a published-history corridor, coverage sphere or ring-based process scene.
Historical geometry follows actual monthly values and preserves calendar gaps.
Coverage nodes indicate observed route fare availability, while matched index
coverage is separately labeled. The process scene is conceptual.

## Foundation

ADR-023 completes the optical identity: graphite, warm white, silver/opal accents
and restrained amber for the independent benchmark. A dark photographic GPU
studio replaces broad room lighting. Geographic particles form the actual India
surface, and optical foil follows real route curves. Fitting includes lower
coastal edges and all separated island layers. Coverage uses a transmissive lens
with fine latitude guides; methodology reuses the route ribbon geometry for its
explicitly conceptual connector. Reflected floor light is illustrative.

Supporting studies render shaded ribbon faces from projected normals, with
pointer-responsive light and retained pose/time on pause. Heading threads extend
the same vocabulary into existing editorial space and hide below 1100px. A
measured selection highlight moves between active segmented controls. It never
delays requests; ordinary selected buttons remain under reduced motion. Shared
heading transitions apply to page navigation, while quote tickets keep their
surrounding page stationary. All motion follows the common accessibility gates.

ADR-022 adds material depth without changing page structure. Studio strips and
a pointer-responsive moving light illuminate the polished India surface. GPU
contours, coastline highlights and masked flecks share the existing clock.
Connections and Depth use distinct fitted camera perspectives. Coastal/island
outlines use four batched draws. Smooth twisted metal bands refine the existing
coverage observatory, process cores and archival gates.

`premium.css` adds metallic highlights, satin surfaces, pointer lighting and
braided route strands. Fare comparisons retain flat actual-value geometry;
gradient shading adds material only. Benchmark, outcome and formula panels
contain decorative `LightStudy.tsx` canvases. These projected ribbon studies use
Canvas 2D, retain their time on pause, cap rendering at 30fps/1.25 pixel ratio and
suspend outside the viewport or hidden document. Reduced motion retains static
art. No new GPU contexts, dependencies or fabricated data are introduced.

`design-system.css` owns semantic surfaces, colors, typography, spacing, controls
and data layouts. `liquid.css` defines supporting composition and route strands;
`atlas.css` supplies shared scene controls and `spatial.css` positions scene data.
Graphite surfaces, warm white typography and silver/opal accents form one system.
Amber identifies the independent historical benchmark; status colors accompany
text. DM Sans, Space Grotesk and DM Mono have explicit system fallbacks. Numeric
comparisons use tabular figures. Fonts load with display swap.

The spacing system uses 4, 8, 12, 16, 20, 24, 32 and 40px units. Small controls
and surfaces have consistent 4-8px corners. Primary actions, semantic status
surfaces, labels, focus outlines and selected states share tokens. Native inputs
use dark color-scheme. Focus is visible and form labels remain explicit.

## Composition and responsiveness

The masthead exposes five views, quick navigation and site motion control.
Page headings identify the task without oversized repeated visual introductions.
Active route, airline, booking window and snapshot date precede the main scene.
The actual primary index and connection inspector sit beside the map. The
measured trajectory, three supporting metrics, flat booking-window comparisons
and exact route records follow directly.

Booking bars use returned average route medians without decorative side faces,
perspective or shadows. At the smallest sizes the five windows wrap into three
columns to keep fare labels readable. Each horizon remains independent. Null
fares have no filled mark and retain the em-dash label.

Desktop tables have sticky headers, search, sorting and aligned fares. Mobile
uses the same semantic table with labeled stacked rows, retaining every field.
Charts, quality and methodology stack purposefully. Complete map dimensions
are fitted before an off-center projection places them in the responsive map
region. Gujarat, the northeast and islands remain in view. Mobile index and
connection details occupy separate rows below the map; controls retain useful
touch targets and keyboard alternatives.

Mobile navigation is a native dialog with explicit focus cycling, restoration
and Escape. Ctrl+K/Cmd+K opens quick navigation; arrow keys move through results.
The URL continues to encode the view and active research filters.

## Motion and states

`motion.ts` combines device reduced motion with the session-level site pause.
The same preference governs WebGL, CSS, ECharts and Web Animations. Typography,
viewport reveals, route-strand highlights, navigation, actual-value bar/coverage
entrances, table reordering, accordions and route-ticket transitions complement
the main scene. Research values are immediate and never count through invented
intermediate prices or indices. Focus cancels entrances around active controls.

Paused and reduced-motion scenes render static compositions. Explicit orbit,
layer controls, filters and route buttons remain usable. Visibility gates stop
frames when the scene is offscreen or the document is hidden. Physical shaders
compile asynchronously; pixel ratio is capped at 1.25 mobile and 1.5 desktop.
Materials, geometry, mask/environment textures and listeners are disposed when
the renderer is replaced. Three.js and charts remain dynamically loaded.

Loading skeletons and a reference-shaped schematic prevent blank initial views.
Scope changes hide incompatible fares and indices while retaining the canvas.
Refresh errors preserve a matching previous snapshot where available. Empty
stores, empty searches, partial quotes, missing history, offline and network
failures have distinct recovery states. WebGL failure selects the existing SVG
map or simple introduction, with a retry. No fake observations are introduced.

## Verification and limits

Connection studies use the shared reference outline and calibrated airports,
including the island groups. Layered edges and titanium shading relate the SVG
cards and tickets to the main scene. Their amber path identifies a configured
connection; its width and decorative motion encode no fare or traffic quantity.
Unavailable fares have a dashed path and no traveling signal. Hover and keyboard
focus reveal optical endpoint apertures and a restrained lighting emphasis on
the same airports in the 3D map. No new page layout or chart mark is introduced.
Supporting studies suspend offscreen; site pause and reduced motion stop their
ambient motion while explicit controls remain available.

The opening is a dedicated fullscreen departure film (ADR-029): 9.4 seconds of
ignition, acceleration, atmospheric ascent, shared-reference India and signature.
Canvas perspective and cached soft light/cloud sprites create depth without an
aircraft model or second WebGL context. The chapter rail measures the film only;
separate readiness labels track the actual initial request and scene. The user
requested a longer film, so a ready workspace waits for that duration before an
850ms curtain/fade. Enter workspace/Escape bypass immediately. Errors and a
22-second pending-service ceiling reveal the ordinary recovery UI. Background
inertness, main focus/scroll restoration and honest values remain. Reduced motion,
saved site pause and unavailable Canvas bypass the duration with a static signature.
Local pause/hidden-document suspension freeze active time; resize preserves the
composition. No refresh, filter or navigation action reopens the film.

The optional Replay scene uses a coordinated 3.2-second active-time Night departure:
perspective runway lights, a lifting route thread, coastline/surface reveal and
airport/connection drawing. It runs explicitly on Overview with Skip
and Replay, while all views start complete. Its localized halos
and procedural floor occupy the existing map region; calibrated geography stays
unchanged. An unavailable scope has no luminous route thread. Controls can complete
that sequence immediately; resize settles into the fitted map. The camera stays stable on hover, changes gently with
route selection and yields to manual orbit/reset. Selection light and inspector
entrances reinforce the same connection; prices and indices never count up.
Page changes use a live 850ms GPU reveal of the previous graphical composition.
Navigation/data updates commit immediately. Reduced motion, pause, offscreen
navigation and resize settle directly into the requested composition. Ticket
snapshots remain confined to quote inspection.

`npm run build` checks TypeScript and production bundling. `check:browser` uses
the read-only API and controlled request interception for failure states:
filters, exports, quotes, focus, history gaps, offline recovery, WCAG scans and
320-1440px layouts. `check:motion` exercises real WebGL, local/global pause,
replay, orbit/reset, complete coast fitting at 320-1920px, delayed filters,
context-loss recovery, keyboard selection and reduced motion.

`check:geometry` compares the shared contour with the independent reference mask.
`check:spatial` verifies actual primary values, continuous surface geometry,
physical layer depth, perspective changes, actual mobile surface contrast,
the persistent canvas across views,
published intervals, real quote dialogs, mobile separation and missing-fare bars.
Use the disposable demo fixture API documented in `frontend/README.md`; tests
do not invoke live collection or access the research store. Screenshots are
saved in the ignored `.preview` directory for visual inspection.

`check:visual` verifies actual GPU pixels change while playing, freeze on site
pause and change again on resume; it also checks rendered supporting-art pixels,
persistent GPU context, selection alignment, offscreen suspension, static reduced-motion art and mobile
fitting. Run browser graphics suites sequentially: concurrent software-WebGL
captures can contend for resources and fail independently of the application.

`check:connections` verifies actual GPU focus pixels in a stationary paused
scene, the shared complete SVG outline, distinct configured route paths, unique
gradient IDs, offscreen suspension, dialog focus restoration, 320-1440px fitting
and unavailable-fare behavior.

`check:choreography` verifies the ordered/frozen/replayed opening, immediate
controls, stable hover, selected and manual camera behavior, live/rapid chapter
transitions, retained canvas and complete selected-route fitting at 320-1440px.
`check:departure` verifies actual white-core runway pixels, configured routes,
settled startup, all-stage keyboard Skip/focus, stable GPU resources over
replay, navigation, responsive targets, reduced motion, delayed/missing data and
unavailable storage.

`check:loader` verifies fullscreen bootstrap, actual independent readiness,
inert background, WCAG audit, focus/ESC/continue, pause, 320-1440px fitting,
reduced motion, request errors, timeout and disabled automatic map choreography.

`check:cinema` verifies distinct rendered pixels for all five stages, active-time
pause/resize/hidden behavior, desktop/mobile captures, reduced-motion exit, disposal,
unavailable Canvas and covered dashboard GPU pause/resume without preference changes.

Headless software WebGL verifies behavior, not physical-GPU smoothness. Manual
screen-reader/real-device checks and hosted Core Web Vitals remain unmeasured.
Lazy Three.js and ECharts chunks retain size advisories.
