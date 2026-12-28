# Project state

## Current phase

Five-route research index with forty live observation dates, ten directed pairs
collected across all five horizons, optional batch analytics, and a nationwide
candidate catalogue with bounded acquisition planning.

## Completed

- 28 December 2026 SerpApi carries the current index as its own series from
  18 December, based on the week of 18 to 24 December (ADR-051). The earlier series
  is unchanged and selectable. The hosted job follows a schedule that fits the free
  plan (ADR-050): T+7 daily, other windows four times a month. The original source
  has been declining since mid-November. The Python suite passes 165 tests.
- Known gaps in the earlier series: no archives for 1 and 10 December, and no IndiGo
  fares from 8 to 21 October.
- Next: decide on linking the two series when ADR-046 has ten shared days (six on
  28 December), and consider a T+21 window, which needs searches the plan lacks.

- 16 December 2026 Insights page (festival wave and premiums, fare runway, booking
  curve, week rhythm, fare clock, airline positions, fare corridor) and Query tab
  (ADR-048). Spark is not installed on the development laptop, so queries there run
  on SQLite. The Python suite passes 142 tests.

- 14 December 2026 live fares through SerpApi (ADR-045): 25 of 25 cells returned
  fares. Parser, quota, outage and index-isolation tests use synthetic responses
  and temporary stores; the Python suite passes 115 tests.
- Daily routine `update-data.ps1` and the source comparison (ADR-046). On
  14 December the sources shared 0 of the 10 days needed, so they stay separate.

- 14 December 2026 data refresh: imported the hosted archives to 13 December into
  the local store, adding 22,123 observations for 48,426 in total. All 26,303
  earlier rows are unchanged and SQLite integrity passes. No archives exist for
  1 and 10 December. A local Google Flights run the same day returned nothing for
  all 25 cells, twice (50 searches). Uniform emptiness on these routes indicates a
  refused or undecodable response, not absent fares, yet the adapter records it as
  MISSING because `flights` 0.9.0 returns None for both. The 50 records were set
  aside in `.run/failed-local-collection-2026-12-14.jsonl`, since they displaced
  the last good snapshot. ADR-045 now records such runs
  as source failures.

- 14 December 2026 interface rebuild (ADR-044): one WebGL sky, five scroll
  chapters and restyled tool pages replace the previous visual modules. Verified
  with the isolated fixture API: production build, three unit suites, explorer,
  finder, catalogue, fare-search and `check:ui` browser checks, including
  automated WCAG A/AA rules, 320 to 1440px layouts, paused and reduced motion, no
  WebGL, GPU loss and service failure. Scrolling measured about 17 ms per frame
  (p95 18 ms) in headless Chrome on an integrated Intel Arc 130V GPU. Physical
  phones, Safari, Firefox and manual screen-reader use are untested. Contrast of
  text directly over the sky was checked by eye, since automated rules cannot
  read canvas. No observation, API or index change.

- 7 November 2026 private GitHub archives synchronized to the local dashboard
  database using the existing canonical archive importer. Verified all 40 remote
  archive Git blob hashes and canonical records before importing; added 18,132
  observations to the existing 8,171, producing 26,303 total (26,175 LIVE and
  128 MISSING) across 29 September through 7 November. All original database
  rows remain byte-for-byte unchanged, and SQLite integrity passes. A consistent
  database backup and replaced local archive backups are preserved under the
  ignored `.run/archive-sync-20261107-201005-007245/backup` directory. This is a
  restore of collected observations, with no new source requests or index changes.

- 7 November 2026 recurring hosted failures traced to incomplete quote coverage:
  today's run saved 357 observations (13/25 LIVE cells), yesterday's 752 (22/25),
  both without source/parser errors. The earlier recovery PR remained unmerged.
  Added explicit operational PARTIAL warnings while preserving the default
  strict research check, fatal source/validation/unattempted/outage conditions,
  pinned-date collection, archive preservation/fallback and bounded retries.
  Wider hosted discovery is manual opt-in. Added main-only data-workflow push
  guards and frontend PR CI alongside backend CI. All 87 isolated local backend
  tests pass. Hosted verification is reported by the PR checks; scheduled
  behavior requires merge. See ADR-043 and `WORKFLOW_DIAGNOSIS.md`.

- 7 November 2026 workspace reduced from 1.12 GiB to approximately 61.3 MiB.
  Removed two broken Python environments, generated visual/browser artifacts,
  isolated old test stores/caches and frontend development packages after a
  successful build. Dashboard now runs from its 1.8 MiB compiled bundle through
  Python; the working core environment remains. Launchers restore dependencies
  only when needed, with repeatable workspace-bounded cleanup. All 34 protected
  data/provenance hashes match; SQLite integrity and all 8,171 observations are
  preserved. Built-app browser inspection, ten priced directions, offer/window
  inspection and mobile rendering pass. See `WORKSPACE_SIZE.md` and ADR-042.

- 30 October 2026 route explorer simplified into one primary journey. Replaced
  stacked forms with a deterministic intent/budget search, priced cards, scope
  chips, optional filters, shared saves and a visible three-route comparison
  dock. Added snapshot-pinned five-window inspection with exact offers and
  disclosed source/condition metadata. Existing exact search/baskets, index
  table and complete airport catalogue remain accessible independently through
  Research tools. Direct route links skip the cinema; the research renderer
  remains mounted and is shown in the index-table workflow. No observations,
  index formulas, canonical fields or collection schedules changed. Interaction,
  URL compatibility and integrity contracts are in `ROUTE_EXPERIENCE.md`.
  Validation: production build, 74 isolated backend tests, 17 frontend engine
  checks and explorer/finder/catalogue/exact-search/dashboard browser suites
  pass. Coverage includes full exports, comparison, stale-response protection,
  keyboard/dialog focus, error/retry and WCAG/mobile fitting. Read-only live
  preview shows ten priced directions and preserves all 8,171 observations.
  Existing graphics chunk advisories and a TestClient deprecation remain.

- 30 October 2026 standardized fare search added to the existing Routes view.
  Reuses airport metadata and saved identities for exact plain-language searches
  and a sequential, snapshot-pinned basket (up to 25 directions). Results expose
  timestamps, source totals, nullable inclusions, withdrawal/unavailability and
  comparability warnings; CSV includes non-price outcomes. Backward-compatible
  metadata preserves historical default IDs and separates known fare conditions.
  MoSPI's T+21 domestic/T+60 international recommendation verified; domestic T+21
  search/authorized collection stays separate from the existing index grid.
  Downloaded plans reuse AeronPay through a paced local runner; credentials and
  authorized provider access remain prerequisites. Browser searches read stored
  observations and never launch the experimental Google transport. No live
  collection, historical-store rewrite or hosted schedule change was performed.
  Strategy, limitations and run instructions: `ROUTE_SEARCH_STRATEGY.md`.
  Validation: 74 isolated backend tests, 11 frontend engine checks, production
  build, guided-search/domestic-catalogue/finder browser suites (keyboard,
  automated WCAG scans, 320-1440px fit, unavailable/error/cancel states and
  shared saves). Read-only live-store audit validates all 8,171 canonical IDs
  and SQLite integrity. All five historical index trends, route medians and
  aggregates match the repository baseline. Existing lazy chunk advisories
  and a dependency deprecation warning remain; no live API credentials tested.

- 29 October 2026 acquisition plan executed locally after user authorization.
  The ten-direction T+7 pilot produced 341 live observations; after validation,
  two extension batches filled all remaining horizons within the shared daily
  budget. All 50 route/horizon cells returned live fares, adding 1,694 canonical
  observations with zero source/parser failures. Restored 4,796 historical
  observations from eight existing local archives before collection, preserving
  the original 1,681 rows; the store now has 8,171 rows. Canonical validation,
  backup/ID preservation, unchanged historical archives, SQLite integrity,
  dated archive round-trip, all-cell API checks, fixed-basket independence and
  real-data browser checks pass. The original research grid passes 25/25 live
  cells; the reverse directions remain outside its index. Daily usage is 50/50,
  so collection stopped. No unattended workflow was activated. Plan and results
  are in `DATA_ACQUISITION_PLAN.md` and `ACQUISITION_RUN_2026-10-29.md`.

- 29 October 2026 nationwide domestic candidate catalogue added. The pinned
  OurAirports snapshot contains 116 eligible scheduled-service IATA airports,
  13,340 directed candidate pairs and 66,700 horizon cells, including both
  directions. This is not a verified nonstop timetable or nationwide quote
  coverage. Added server paging/filtering/export, honest uncollected states,
  national saved pairs/comparison and a separate catalogue tab. Fixed-index
  basket remains five routes; no historical prices were altered or invented.
  Added bounded reverse-first, focused and balanced/least-attempted plans and
  shared 50-search/day accounting. Daily workflow changes prepare national
  discovery after the pilot but require merge to activate on GitHub. No live
  national collection was triggered during implementation. Scope, search
  strategies, measurement and remaining feed requirements are documented in
  `DOMESTIC_EXPANSION.md`.
  Validation: production build, 50 backend tests, seven finder engine checks
  and dashboard/finder/national browser suites pass. The installed collector
  library recognizes 106 of 116 directory airports; automatic plans exclude
  unsupported airports without shrinking the catalogue. A 25-cell compatible
  plan was generated and validated without live requests. National discovery
  accepts recorded MISSING/SOLD_OUT outcomes; unattempted cells and source/
  parser/validation errors fail. The pilot still requires live coverage.

- 29 October 2026 route discovery implemented before collection expansion.
  Routes now opens with a finder for origin/destination, directed city and code
  search, city aliases, quote budget, availability, local saved routes and up
  to three comparable connections. Lowest observed quote is exposed separately
  from the route median and index, with shared latest-offer deduplication and
  null missing values. Finder state survives in URLs; saved route IDs stay in
  the browser. Lists page at 12; exports include every filtered result. Optional
  art is bounded to six studies and the network scene to 24 connections with
  disclosure and focused-result inclusion. Command search is bounded and opens
  the finder. No routes, collection requests, research data or index methods
  changed. Validation uses temporary demo stores and simulated larger networks.
  Production build, 26 backend tests, seven finder engine checks and browser,
  finder, connection, spatial and instrument suites pass. Coverage includes a
  306-route browser mock, 1,000-route engine sample, full filtered exports,
  saved routes with blocked storage, URL recovery, comparison, actual quote
  inspection, keyboard/WCAG scans, 320-1440px fitting and shared GPU lifecycle.
  Finder controls remain stationary during interaction; decorative studies
  retain pause/reduced-motion behavior. Existing large lazy chunk advisories
  remain; physical-device performance has not been certified by these checks.

- 28 October 2026 workflow repair prepared: confirmed the latest daily run
  saved its archive then failed coverage (15/25 cells, zero source/parser
  failures); 27 October similarly had 17/25. Weekly analytics on 25 October
  succeeded. Added opt-in MISSING-only recovery with a 60-second cooldown,
  four-second pacing, a persisted two-attempt cell/day budget and date-boundary
  checks. Preserve all attempts and strict coverage failure. Added per-cell
  Actions summaries and a backend PR test workflow; branch pushes cannot start
  research collection. All 23 isolated local backend tests pass. Hosted recovery
  effectiveness is unverified until the change is merged and collection runs.

- 9 October 2026 crafted aviation instrument environment (ADR-036). Preserve
  all five views, the dark identity, calibrated India outline and restored
  Aerostat entrance. Added recessed graphite beds, beveled titanium edges,
  engraved details, physical route mounts and bearing-aware close-up cameras.
  Network framing includes the complete housing; separated contours clear the
  lowered bed. Archive, coverage and methodology share filtered material craft.
  Camera approaches and optical reveals share transition progress; broad studio
  lighting follows the chapter. Existing route cards/register controls preview
  the same calibrated connection and exact median without changing API scope.
  Both charts reveal plotted SVG strokes while retaining exact values and gaps;
  inspection/pause settles the full line. No sound, additional dependency,
  external asset, backend, collection, geography or research-store changes.
  TypeScript/production build and all 17 functional/GPU suites pass, including
  new instrument pixel/disposal/linked-preview checks, eight-width framing,
  original contour overlap, connection lighting, startup, WCAG, keyboard,
  offline/error recovery and reduced motion. Scripts default to the isolated
  5174/8001 fixture; the normal 5173/8000 services remain separate. A paused
  portrait-return timeout passed its isolated rerun; failure diagnostics remain.
  The production preview cadence harness also passes: eight scenes at desktop
  and narrow widths sustain about 60 renders/s on native Intel Iris Xe, with no
  sampled >34ms intervals or long tasks. Physical-phone/Web Vitals claims remain
  unverified; existing lazy bundle advisories remain. Evidence and limits are in
  `FRONTEND_PERFORMANCE_2026-10-09.md`.

- 9 October 2026 Aerostat wordmark restoration, at the user's request. Restore
  the rising/rotating letter entrance, original easing and 45ms stagger at the
  fixed signature anchor. Its paused CSS timeline follows the film clock; all
  other startup continuity corrections remain. Reduced motion shows the settled
  wordmark. The film regression checks actual staggered poses and mid-reveal pause.
  Production build, cinema and loader suites passed, including accessibility,
  320-1440px fit, reduced motion, readiness/error recovery and the clean dissolve.

- 9 October 2026 startup continuity correction (ADR-035). Preserve the aviation
  film and existing analytical interface. Remove the unrelated iris/light loop,
  flying workspace snapshot and staggered signature entrance. Captions and
  wordmark use the film's active-time clock and fixed anchor; the atlas stays
  visible through the ending, then one 650ms opacity dissolve reveals the
  stationary workspace. No GPU readback/temporary picture remains. Existing
  actual readiness, pause/hidden state, skip, reduced motion and retry/fallback
  behavior remain. The expanded film regression covers a short 1271x587 window,
  delayed readiness after film completion, shared text/pixel pause and stationary
  intermediate dissolve. Research and findings are in
  `STARTUP_MOTION_REVIEW_2026-10-09.md`. Sound remains deferred; APIs, observation
  storage, calibrated geography and analytical layouts remain unchanged.
  TypeScript/production build and six targeted suites passed: cinema, loader,
  departure, choreography, observatory and motion. These include automated
  WCAG/keyboard checks, 320-1920px fitting and context-loss recovery. Desktop,
  mobile and short-window captures and the live startup were inspected. Existing
  lazy chunk advisories and physical-device/Web Vitals limits remain.

- 9 October 2026 physical observatory studies (ADR-034), following the Oryzo
  reference. Added explicit, reversible route portraits with original airport
  anchors, route cycling without changing API scope, machined material details,
  a route-centered India/globe optical handoff, exact published-month camera
  inspection, segmented availability housing and sectionable method stations.
  Twelve authored iris blades extend the existing readiness-aware runway film.
  Preserve all five views, calibrated India geography, analytical tables and
  research values; sound remains deferred. Static method housings are batched
  and section plates instanced. Supporting ribbons retain their tessellation
  without redundant internal strokes and suspend animation when mostly clipped.
  Production build, all 16 functional/GPU frontend suites and the extended
  rendering-cadence harness passed; spatial, portrait, archive and observatory
  suites passed again after batching. Seven isolated foundation tests passed.
  See `ORYZO_VISUAL_STUDIES_2026-10-09.md` and
  `FRONTEND_PERFORMANCE_2026-10-09.md` for evidence and performance limits.
  No backend, dependency, observation-store, collection or index changes.

- 9 October 2026 final visual review and further research (ADR-033). Retained the
  aviation observatory, five views, complete India outline, globe and real data.
  Published-month inspection now connects the keyboard slider/year marks, exact
  chart crosshair/table row and 3D cursor/aperture. Excluded selections clear on
  interval changes; missing months remain gaps. Methodology has a complete fitted
  composition and separate notes/controls at seven widths. Its safe camera fit
  is reused rather than solved ten times per draw. Supporting optical studies
  reuse projected vertices and one rotation basis without reducing tessellation.
  Native captures exposed rectangular atmospheric cloud seams, independently
  of HDR. Deterministic 64-by-64 noise texels and continuous interpolation remove
  them; native and forced SwiftShader gradient/disposal checks pass.
  Production build and all 16 frontend checks passed; archive/spatial/visual
  checks passed again after final optimizations. Seven backend foundation tests
  passed. Sustained native headless rendering measures about 56 draws/s for
  India, globe, history, quality and narrow India/globe layouts; methodology
  varies around 51-53, with some longer intervals and no long JavaScript tasks.
  See `FRONTEND_PERFORMANCE_2026-10-09.md` for exact percentiles and limitations.
  Physical-phone FPS and hosted Core Web Vitals remain unmeasured; lazy bundle
  advisories remain. New primary-source design research and further opportunities
  are in `VISUAL_DIRECTION_RESEARCH_2026-10-09.md`. Sound stays deferred.
  Latest daily collection on 8 October succeeded; the 7 October failure was
  20/25 live route/horizon cells with no source/parser errors, not a frontend
  build failure. No collector, research-store write, dependency, API or index
  methodology change was introduced.

- 8 October 2026 city-to-city connection lighting correction (ADR-032), following
  the clarification that the India connections were glitched while the atlas
  was open. Preserved the map, calibrated cities, existing 3D route curves,
  globe, scene controls and interface. `RouteConnection.ts` replaces overlapping
  reflective tubes/foil with continuous antialiased screen-width paths and a
  bounded soft halo. Studio lights no longer break route illumination into
  bright patches. Flow/markers fade at endpoints; trailing points no longer wrap
  to the opposite city. Unavailable routes are static dashed strokes without
  traveling highlights or markers. Shared scene ownership releases resources.
  Reviewed actual Intel Iris Xe captures on initial India and after globe return.
  Production build and eight targeted frontend suites passed: route-lighting,
  connections, observatory, motion, choreography, departure, stability and spatial.
  The new isolated route-lighting regression also passed with explicitly forced
  SwiftShader. Both backends retain continuous path pixels on HDR desktop/direct
  mobile, with zero changed pixels from studio light movement, endpoint-wrap
  discontinuity or unavailable-route movement in the controlled tests. A separate
  reconstruction of the old reflective layering changed thousands of pixels
  under the same studio-light movement, confirming its lighting sensitivity.
  Representative desktop draw calls fall from 65 to 55; this is not an FPS
  measurement. Lazy GPU/ECharts size advisories remain; the GPU chunk is roughly
  719 kB/194.6 kB gzip. No API, observation store, geography or collection change.
  Normal localhost:5173/API:8000 remain available. No unresolved check failures.

- 8 October 2026 atlas shimmer correction and globe inspection refinement
  (ADR-031). The finished membrane no longer draws its subpixel formation
  particles. Engravings, route-foil weave and globe graticules filter unresolved
  detail; broader reflective lobes and MSAA mask smoothing retain the material
  and exact shared geography. Contour underlays hide when assembled and clear
  the lowest deformed/beveled rim during depth exploration. India/globe changes
  share the existing same-context wipe, with direct paused/reduced settling.
  Geographic endpoint apertures and eased route emphasis identify actual
  configured connections. Globe lights freeze in place rather than resetting
  to arc midpoints. No international observations or sound were introduced.
  An isolated Vite GPU regression mounts no application and requests no API.
  In its fixed 90px interior patch, the old surface produced 66-72 unresolved
  bright pinpoints per frame; the corrected surface produced zero. Mean temporal
  fine-detail change over twelve fractional-motion frames fell from 0.13864 to
  0.03449 (about 75%), with visible material contrast retained. These are controlled
  headless-rendering measurements, not physical-device FPS or driver guarantees.
  TypeScript/production build and all twelve frontend checks passed: stability,
  geometry, browser, spatial, motion, visual, observatory, choreography,
  departure, connections, loader and cinema. Full-app checks used the disposable
  fixture store; seven backend foundation tests also passed. Corrected the older
  motion test's accessible-name selector to match "Reassemble layers". Reviewed
  actual desktop/mobile India, separated contours and focused globe captures.
  The GPU chunk is approximately 718 kB/194.2 kB gzip; existing lazy GPU/ECharts
  size advisories remain. Normal localhost:5173/API:8000 return HTTP 200 and the
  original observation store is untouched. No unresolved regression failures;
  physical-device smoothness remains unmeasured.

- 8 October 2026 optical observatory refinement and global outlook (ADR-030),
  following the approved design research and globe expansion request. Preserved
  the existing five views, API, business logic and calibrated India outline.
  Desktop GPU scenes now use HDR bright-light diffusion, a procedural cloud
  atmosphere and reference-shaped contact shade; small/unsupported stages retain
  direct rendering. Chapter wipes alternate linear targets without feedback or
  duplicate display transforms. The film's final shot projects the actual
  covered workspace into its viewport position with feathered edges, releasing
  its temporary Canvas snapshot on uncovering. Existing film timing, independent
  readiness, skip, failure and reduced-motion behavior remain intact.
  India atlas / Globe shares one GPU context and scene controls. Public-domain
  Natural Earth coastlines and verified OurAirports positions provide geographic
  context for only configured domestic connections. Available connections carry
  illustrative light beads; unavailable connections stay dashed. Picking respects
  Earth occlusion and mobile labels use anchored leaders. International collection
  is explicitly planned, with no fabricated international observations or API.
  Observation replay uses real dated index/coverage points with a chart crosshair,
  keyboard scrubbing and optional playback. Latest route fares/snapshot metrics
  retain their own date; historical fares are not invented. Range/scope changes,
  hidden/offscreen states and site pause stop playback. Method cards focus their
  conceptual GPU stations; coverage controls focus actual fare availability in
  the existing lens, separately from matched index coverage. An instrument
  monogram, airport-pair notation, dated inspector and consistent material surfaces
  refine the current interface. Mobile composition separates controls, geographic
  scene, index and inspection rather than overlapping them. Optional sound remains
  deferred. Geography provenance is recorded in GLOBE_ASSETS.md.
  TypeScript/production build and all eleven frontend suites passed against the
  disposable fixture service: browser, motion, geometry, spatial, visual,
  connections, choreography, departure, loader, cinema and observatory. A mobile
  inspector overlap found by spatial checks was corrected and rechecked. Final
  observatory/browser/spatial/visual/connections checks also passed against the
  production preview. Seven backend foundation tests passed. Reviewed actual
  desktop/mobile globe, India, replay, coverage/method and handoff captures. Globe
  perspective changes do not accumulate GPU resources; the accurate India
  geometry still passes 99.21% reference overlap with Gujarat/northeast/14 islands.
  Entry is approximately 338 kB/105.5 kB gzip, CSS 126 kB/23.7 kB gzip; lazy GPU
  and ECharts chunks remain approximately 716/194 kB and 502/171 kB gzip, with the
  existing size advisories. Physical-device FPS, manual screen-reader conformance
  and hosted Core Web Vitals remain unmeasured. Normal localhost:5173/API:8000
  are healthy and preserve the original demonstration store (latest 28 September).
  No collector, research-store write, dependency or sound feature was introduced.

- 6 October 2026 fullscreen opening rebuilt as a cinematic departure film (ADR-029)
  following the request for a longer, more complex sequence. Five shots share
  9.4 seconds of active time: ignition, accelerating perspective runway, ascent
  through feathered cloud layers, illuminated reference India and a staggered
  signature. A curved atmospheric limb, long-exposure thread, reflective light
  sprites, optical rings and only configured API connections provide the detail.
  Ready content waits for the requested film, then enters through an 850ms curtain.
  Actual data/scene readiness remains separate from the film timeline. Enter/ESC
  bypass, errors reveal retry controls and pending services have a 22-second limit;
  existing requests time out at 20s. Reduced/site-paused motion and unavailable
  Canvas bypass the hold. Local pause, hidden-document events and resize preserve
  active time. No aircraft model, data fabrication, dependency or second WebGL
  context. The covered dashboard initializes, then pauses its GPU until handoff,
  restoring the user's preference without saving a new pause setting. Film frames
  are capped at 60fps/1.5 DPR, with fractional timing retained on high-refresh
  displays, cached sprites and chapter-only React updates. The exact final frame
  is forced even when the frame cap would skip it; this fixes a hang discovered
  by the full GPU regression. Disposal cancels RAF/listeners and releases buffers.
  Production build and all ten frontend checks passed against the isolated fixture
  preview/API: cinema, loader, browser/accessibility, motion, choreography,
  departure, visual, connections, spatial and geometry. Final pacing changes were
  rechecked by cinema/loader. Film checks verify distinct actual pixels for all five
  stages, exact terminal time, pause/resize/simulated hidden events, mobile framing,
  unavailable Canvas and GPU pause/resume. Desktop/mobile stages were captured and
  reviewed; cloud sprite edges and outline/caption separation were refined.
  Geometry overlap remains 99.21%, with Gujarat/northeast and 14 islands intact.
  Main bundle is approximately 330 kB (102.8 kB gzip), CSS 116 kB (22.0 kB gzip);
  the existing lazy Three/ECharts size advisories remain. Normal localhost:5173
  and the original API are healthy with 2,325 observations. Physical-device frame
  rates, hosted Core Web Vitals and manual screen-reader conformance remain
  unmeasured; the rendering cap is not a measured physical-device FPS guarantee.

- 6 October 2026 opening scope corrected to a dedicated fullscreen loading screen
  (ADR-028). CSS perspective runway lights, an SVG flight thread and the Aerostat
  wordmark render before the lazy GPU module. Readiness labels track the initial
  dashboard request and scene initialization without synthetic progress or a
  minimum hold. A 420ms fade reveals the completed dashboard; automatic in-page
  choreography is disabled and the prior study remains explicit Replay only.
  Enter workspace/Escape, request errors and a 12-second upper bound provide exits.
  The covered shell is inert/aria-hidden, dashboard shortcuts are suspended,
  scrolling is restored and focus transfers after React removes the inert state.
  Local/site pause, reduced motion and saved 2D/WebGL fallback are supported.
  Loader lamps use a narrower mobile runway so lights remain in frame. Refresh,
  filters and navigation never reopen bootstrap. No renderer, dependency, API,
  geography, observation or index change. Production build and five browser suites
  passed: new loader plus browser/accessibility, motion, choreography and departure.
  Checks used the disposable fixture API/preview; desktop/mobile loader captures
  were reviewed. The loader check covers independent data/graphics readiness,
  WCAG audit, inert background/shortcuts, focus/ESC/continue, pause, 320-1440px fit,
  reduced motion, errors and stalled-service release. A replay phase probe now
  excludes the initial settled frame before sampling the explicit sequence.
  Main bundle is approximately 321 kB (99.3 kB gzip), CSS 114 kB (21.7 kB gzip);
  existing lazy Three/ECharts size advisories remain. Normal localhost:5173 and
  the original API are healthy with 2,325 observations. Physical-device performance
  and manual screen-reader conformance remain unmeasured.

- 6 October 2026 Night departure (ADR-027) completed in the existing introductory
  stage. A procedural perspective runway with 80 instanced white-core lights leads
  into a luminous thread that morphs onto an available configured route, followed
  by the complete India surface and airport/connection handoff. One 3.2-second
  active-time clock coordinates the sequence. The existing camera fit remains its
  sole owner; shader projection keeps the thread aligned with the actual route and
  world matrix. Ordinary floor/particle lighting blends back in as India resolves.
  The layout, five views, controls, immediate research values, API and index remain
  unchanged. No graphics dependency, renderer/context or bloom pipeline was added.
  The opening runs once per tab session on Overview with Skip/Replay; other direct
  links start complete. Skip restores focus when its focused button is removed.
  Selection, orbit, layers, navigation, viewing mode and resize provide immediate
  exits. Pause preserves active time, reduced motion starts/settles static, and
  offscreen/hidden rendering stays suspended. Missing/delayed quotes create no
  invented route thread and never delay completion; storage failure is supported.
  Production build and all eight checks passed against the isolated fixture
  API/preview: browser/accessibility, motion, geometry, spatial, visual, connections,
  choreography and new departure. Tests cover actual runway pixels, calibrated
  routes, per-session refresh, every Skip phase, keyboard focus, stable replay GPU
  resources, mobile targets, unavailable data/storage and late responses.
  Desktop/mobile captures and the final handoff were reviewed; scoped opening
  controls also passed automated WCAG checks, with no browser/shader errors.
  Captures await the first new runway frame after Replay and fitted viewport after
  resize, avoiding stale-clock/resize races. The captured scene retained 43 GPU
  geometries and four textures across its phases; opening meshes stop drawing on
  completion. Reference silhouette overlap remains 99.21%. Normal localhost:5173
  is healthy against the original API with 1,681 observations. Production chunks
  are approximately 317 kB main (98.3 kB gzip), 629 kB lazy GPU (161.6 kB gzip),
  502 kB lazy charts (170.9 kB gzip) and 107 kB CSS (20.2 kB gzip). Existing lazy-size
  advisories remain. Physical-device frame rates, hosted Core Web Vitals and manual
  screen-reader conformance remain unmeasured.

- 6 October 2026 cinematic choreography (ADR-026) completed within the existing
  Stratosphere layout. The opening traces coastal layers, forms the metal surface
  under a traveling reflection, introduces calibrated airport lights and draws
  connections through one shared GPU clock. Controls bypass the entrance, pause
  preserves its stage, replay restores Atlas, and reduced motion starts complete.
  Hover keeps the camera stable; selected connections coordinate a fitted camera
  cue, endpoint light, route emphasis and the real fare inspector. Manual orbit
  releases the cue. Unavailable fares have no foil or traveling signal.
  Navigation commits useful content immediately and reveals the next GPU chapter
  through a reusable framebuffer texture, retaining the existing renderer. Rapid
  navigation captures the current composite; resize/disposal release the texture.
  Ticket transition cleanup now tracks source ownership. No new dependency, GPU
  context, layout replacement, API contract, index or observation change.
  Production build and all seven checks passed: browser/accessibility, motion,
  geometry, spatial, visual, connections and new choreography. Browser checks used
  the separate disposable fixture API/preview; actual desktop/mobile GPU captures
  were reviewed. Complete selected-route fitting is checked at 320-1440px and
  general coast fitting at 320-1920px. Reference overlap remains 99.21%. The normal
  localhost:5173 site responds successfully and the original API remains healthy
  with 1,681 observations. An accordion probe's fixed 400ms wait was sensitive to
  software rendering; it now checks the 300ms animation duration and awaits actual
  completion with a bounded timeout. Production chunks are approximately 316 kB
  main (98.1 kB gzip), 622 kB lazy GPU (159.5 kB gzip), 502 kB lazy charts (170.9 kB
  gzip) and 106 kB CSS (20.1 kB gzip). Existing lazy-size advisories remain;
  physical-device frame rates, hosted Core Web Vitals and manual screen-reader
  conformance remain unmeasured.

- 6 October 2026 connection refinement (ADR-025) completed within the existing
  Stratosphere layout. Route cards now use layered miniatures of the same complete
  India reference outline, with actual calibrated connection endpoints and
  separate SVG gradient IDs. The selected miniature continues into the real
  quote dialog; unavailable fares omit the traveling signal. Cards/tickets share
  offscreen suspension, site pause and reduced motion. Hover and keyboard focus
  reveal two optical airport apertures in one batched GPU draw and blend warm
  endpoint lighting into the existing membrane shader. Pending/empty scopes clear
  stale focus; geometry, camera fitting, API contracts and research values remain
  unchanged. No graphics dependency or additional GPU context was added.
  Production build plus browser/accessibility, motion, geometry, spatial, visual
  and new connection checks passed against an isolated disposable demo database
  on separate API/preview ports. Normal localhost:5173 still uses the original
  research API, with 1,681 observations. Geometry overlap remains 99.21%.
  Pixel verification compares a stationary paused scene with/without route focus.
  An initial capture scrolled away from the hovered route and correctly cleared
  focus; keeping scene and route strip visible resolved the probe. Dialog tests
  now await actual close/transition completion rather than fixed timing. The
  general browser test uses an available fixture carrier instead of assuming 6E.
  `frontend/scripts/fixture-api.py` documents a repeatable temporary-store workflow.
  Production chunks are approximately 315 kB main (97.9 kB gzip), 618 kB lazy GPU
  (158.3 kB gzip), 502 kB lazy charts (170.9 kB gzip), and 106 kB CSS (20.1 kB gzip).
  Existing lazy-size advisories remain; physical-device frame rates, hosted Core
  Web Vitals and manual screen-reader conformance remain unmeasured.

- 6 October 2026 Stratosphere visual identity (ADR-024) completed with Nocturnal
  India lighting. Existing layout, navigation, five pages, controls, actual
  analytical marks and API behavior are preserved. Midnight navy instrument
  surfaces, titanium/silver accents and amber airport light now extend across
  scenes, supporting panels, charts, dialogs and SVG/simple fallbacks. One
  atmospheric plane supplies horizon/airflow lighting inside the existing GPU
  renderer. The unchanged reference-shaped India membrane uses anisotropic
  metal, filtered brushing and gentler waves, with warm illumination and shared
  texture beacons at configured airport coordinates. Coverage optics, process
  connector, history, route foil and projected supporting bands share the same
  material/light direction. Heading threads use flowing air curves. No graphics
  dependency, additional GPU context, backend/index or observation changes.
  Production build and read-only browser/accessibility, motion, geometry,
  spatial and visual checks passed. New pixel checks verify actual scene change
  during play/resume and a frozen image during site pause. A strict PNG-byte
  comparison initially failed on a single edge pixel differing by one channel
  level; decoded comparison with one-level capture tolerance passed, with scene
  frame/geometry unchanged. Desktop/mobile scenes and supporting panels were
  inspected; a focused reduced-motion check verified method label placement.
  The reference silhouette retains 99.21% overlap and the API has 1,681 records.
  Production chunks are approximately 314 kB main (98 kB gzip), 615 kB lazy
  graphics (157.4 kB gzip), 502 kB lazy chart renderer (171 kB gzip) and 104 kB
  CSS (19.5 kB gzip). Lazy bundle advisories remain. Physical-device frame rates,
  hosted Core Web Vitals and manual screen-reader conformance are unmeasured.

- 6 October 2026 completed optical-material visual pass (ADR-023), retaining the
  existing pages, layout, navigation and research functionality. The reference
  India membrane assembles from geographically masked particles under a dark
  photographic studio environment. Physical route foil, traveling light,
  etched surface contours and reflective depth share one persistent GPU canvas.
  Coverage uses a transmissive lens with metal bands and fine latitude guides;
  methodology reuses the foil geometry along its conceptual process connector.
  Supporting ribbon studies, desktop heading threads and measured selection
  highlights connect the interface to the scene. Quote transitions keep the
  page stationary. Site pause, reduced motion, offscreen/hidden suspension and
  accessible static controls remain supported. Route-light trails now use one
  dynamic point buffer instead of seven separate meshes per connection; coastal
  layers remain batched into four draws. No graphics dependency, API contract,
  backend/index behavior or observation changes. Production build and read-only
  browser/accessibility, geometry, spatial, motion and visual checks passed,
  including sequential reruns for the final performance/transition changes.
  Independent reference overlap remains 99.21%; the API has 1,681 observations.
  Production chunks are approximately 314 kB main (98 kB gzip), 605 kB lazy
  graphics (155 kB gzip) and 502 kB lazy chart renderer (171 kB gzip). Lazy size
  advisories remain. Headless software-WebGL checks do not establish real-device
  frame rates, hosted Core Web Vitals or manual screen-reader conformance.

- 6 October 2026 material and motion refinement, preserving the existing page
  structure after the user's clarification. The India surface has studio metal
  reflections, animated etched contours, coastal light, masked flecks and
  pointer-responsive illumination. Connections and Depth have distinct fitted
  camera perspectives; complete contour layers and islands stay within the
  reserved scene region. Existing coverage, process and archival scenes use
  sculpted metal bands. Braided route cards, satin controls and projected ribbon
  art extend the visual treatment into existing supporting panels. No new
  graphics dependency or GPU context, backend/API/index change or observation
  mutation. Supporting Canvas 2D art uses a 30fps/1.25 pixel-ratio cap and preserves
  its time on pause; offscreen/hidden suspension and static reduced motion are
  verified. Batched geographic outlines use four draws rather than sixty.
  Build, browser/accessibility, motion, geometry, spatial and new visual-lifecycle
  checks passed. Sequential browser reruns resolved screenshot/timeout failures
  seen when software-WebGL checks ran concurrently. Reference silhouette overlap
  remains 99.21%; API health reports 1,681 observations. Production chunks are
  approximately 311 kB main (97 kB gzip), 607 kB lazy graphics (155.5 kB gzip),
  and 502 kB lazy chart renderer (171 kB gzip). Lazy size advisories remain;
  physical-device smoothness and hosted Core Web Vitals are unmeasured.

- 6 October 2026 liquid atlas revision following user feedback: the running
  frontend replaces aircraft, hex tiles, 3D fare sculptures and isometric bars
  with a continuous reflective India membrane and suspended route strands.
  The actual scoped index and current connection share the main composition;
  Atlas / Connections / Depth control perspective and contour separation.
  Repeated oversized introductions and duplicate wire illustrations are removed.
  All five views share the graphite/sage system and persistent GPU canvas.
  Responsive projection fits the complete reference outline; mobile index and
  connection details use separate rows. Flat booking bars preserve actual
  medians and null prices. No backend, API, index or datastore changes.
  TypeScript/build, read-only browser/accessibility, motion, geometry and spatial
  checks passed. Spatial checks cover surface depth, real values, mobile
  separation and actual rendered material contrast; distance fog is removed
  so responsive camera fitting cannot make the map disappear on phones. Physical-device smoothness and hosted Core Web Vitals remain
  unmeasured; lazy graphics/chart bundle advisories remain.

- 6 October 2026 spatial frontend pass: one persistent Three.js canvas now serves
  all five views. The overview has a native-scroll network/aircraft/fare journey;
  other views have an aircraft study, published-history corridor, route-availability
  observatory and conceptual process gates. GPU shaders animate particle morphs,
  airflow highlights and floor lighting. Fare columns encode existing horizon
  medians; missing prices remain absent. History uses the selected published
  interval with calendar gaps. Native route-ticket transitions preserve real
  observations, focus and Escape. Static chapters and simple views remain usable
  under reduced motion or WebGL failure. No backend or datastore changes.
  Production build, geometry, browser/accessibility, motion and spatial checks passed;
  the contour retains 99.21% overlap with the supplied reference. Spatial checks
  independently compare actual column extents with API median-fare ratios,
  exercise absent-price geometry, verify published interval updates and native
  route-ticket snapshots, and fit all five fare columns at 320–430px. Desktop and
  mobile captures were inspected. The API remains healthy with 1,681 records.
  Physical-device frame rates and hosted Core Web Vitals remain unmeasured; lazy
  Three.js/ECharts chunks retain size advisories (614/502 kB, 158/171 kB gzip).

- The visual composition has been substantially redesigned after the initial
  conservative pass: the fixed forest sidebar is replaced by a horizontal
  masthead; the overview has one ink-colored index/trajectory stage, an ice-blue
  schematic with current-fare previews, vertical horizon comparisons and
  numbered analytical sections. All five views use the new cobalt/ink system.
  The first observed value, gaps, API filters and research-store contents remain
  unchanged.

- Frontend elevated with a shared semantic design system, readable font
  fallbacks, more prominent snapshot scope, restrained surfaces, consistent
  controls, sticky desktop table headers and labeled mobile route rows.
  Mobile navigation now uses a keyboard-managed native dialog; skip links and
  command-palette arrow keys work across views. Offline, network, timeout and
  render failures offer recovery. Booking, quality and methodology components
  are separated from the app shell. No backend contracts or observations change.

- Frontend rebuilt as the Aerostat research workspace: responsive forest/lime design, five navigable views, interactive route schematic, quote inspection dialogs, searchable/sortable routes, scoped CSV downloads, keyboard quick navigation, custom historical intervals, exact values tables, explicit loading/empty/failure states, and reduced-motion support. Browser integration checks cover filters, exports, focus restoration, historical gaps and 320?1440px layouts.

- Project architecture and data rules documented.
- Canonical observation, demo adapter, local store, index, API, and custom dashboard created.
- CSV importer added for validated external observations.
- Optional AeronPay adapter and parser mapping added; credentials are unavailable.
- Optional Google Flights web adapter added. A 29 September 2026 pilot stored 56 DEL–BOM T+7 observations in `data/live-observations.sqlite3` with parser version `google-flights-2`. The first parser sample is preserved separately in `data/live-probe-parser1.sqlite3` after correcting the library's `_6E` enum name to carrier code `6E`.
- Full-grid collection now covers all five routes and five booking horizons. The 29 September 2026 live database contains 842 valid Google Flights search observations across all 25 cells; no cells were missing or unavailable in that run.
- A separate 2022 historical reference snapshot was obtained from the publisher's Aertrip CSV. `data/historical-reference.sqlite3` contains 2,906 valid fares and one preserved rejected row; the publisher states only a 5 February 2022 collection date. It is excluded from the live index.
- The private daily collector is active in `Rachith-M/bda`. Its first hosted run on 29 September 2026 succeeded: it restored all 842 archived observations, skipped the 25 already covered cells, and reported 25/25 live-fare cells with zero source/parser failures. The 29 September pilot is committed as `data/live-archive/2026-09-29.jsonl.gz` (8,748 bytes). A scheduled run that fetches new fares from GitHub's network has not happened yet.
- The dashboard API and interface now expose observed airline codes per route and an airline selector. The 29 September sample includes carrier codes 6E, AI, IX, QP, SG, and S5 across the configured routes.
- The trajectory panel now displays a visible, labeled reference line and the observed date when a live series has only one day. It becomes a measured trajectory after a second day's collection.
- The archive check requires at least one live fare in every configured route and horizon cell; a missing quote no longer counts as complete coverage.
- The frontend launcher now resolves `npm.cmd` from `PATH` and uses the current system Node installation (v26.10.0 in this shell).
- An independently labeled historical chart displays 141 monthly MoSPI All India Combined airfare item CPI records from January 2014 through December 2025 (2012=100). The preserved official API response is served separately from the live research index, with 1Y, 5Y, and full-history views. Three months absent from the response remain gaps.
- Temurin OpenJDK 25.0.4.1 LTS was installed under the user's `Tools/Java` directory. The user-level `JAVA_HOME` points to it, and the Windows PowerShell all-hosts profile places its `bin` first so `java` resolves to Java 25 in new PowerShell sessions.
- An optional PySpark 4.2 batch job now validates dated canonical archives and writes partitioned observation, daily median-fare, and status-count Parquet datasets without altering archives. The dashboard now distinguishes the latest collection attempt from the latest computable index date and displays failures that follow the last priced day.
- The private hosted collector committed a 30 September 2026 archive. It has been imported into the local live store, adding 839 observations; its archive check reports live fares in all 25 configured cells and no source/parser failures. The local store now contains two observed dates.
- The local all-route T+7 matched index is 100.0 on 29 September and 108.5 on 30 September, with 5/5 configured routes represented on both days. This is a two-day research signal from one metasearch source, not a nationwide price trend.

## In progress

- Assessing reliability, source access requirements, and India route coverage for the free collector.

## Not started

- A sustained live source access assessment and additional airline/OTA adapters.
- A credentialed live-source network check and coverage assessment.
- Any provider credential or formal source permission, if needed for sustained collection.
- Verified DGCA route weights and external benchmark comparison.
- Long-running collection and a real 30-day observation history. PySpark 4.2 is installed locally, but Windows Parquet writing is blocked by the missing Hadoop `winutils.exe`; the private Linux Actions job passed on 1 and 4 October 2026; local Windows writing remains blocked.
- A multi-day, India-specific historical quote archive with exact observation timestamps and comparable booking horizons.

## Current prototype scope

Five representative routes, five booking horizons, deterministic demo data, and a clearly labeled research index.

## Known issues

- Demo observations demonstrate the pipeline but do not represent market prices.
- Route weights are equal until a verified weight source is integrated.
- The Google Flights grid is a single-day search sample, and its quotes have not been checked against checkout prices. A time-series index requires collection on later dates.
- The public page can change or restrict automated access; sustained use remains unproven.
- A Google Flights result set may omit flights or carriers. The airline selector shows observed coverage, not every airline operating in India.
- The old Oracle Java 10 launcher remains on the system PATH, but new Windows PowerShell sessions use the Temurin 25 profile setting. Other shells may require their PATH or JAVA_HOME to be refreshed.

## Verification

- 5 October 2026 cinematic overhaul: all views now have kinetic headings and
  pointer-responsive procedural wire sculptures. Route portals use real rows
  and open quote inspection; booking columns retain real fare heights. Quality,
  history and methodology have distinct animated instruments. SVG and WebGL
  now share contours traced from the supplied India reference (mainland plus
  14 islands), frontend airport calibration and complete camera fitting.
  Independent pixel-fixture overlap is 99.21%. Build, geometry, browser and
  motion checks passed, including WCAG scans, 320–1920px layouts, canvas/site
  pause, portal dialogs, filtering, context loss and reduced motion. Physical
  GPU/device smoothness and hosted Core Web Vitals remain unmeasured. Lazy
  Three.js/ECharts size advisories remain. No observation/API/index changes.

- 5 October 2026 workflow investigation: the daily runs on 1 and 5 October
  failed only the strict coverage check, after successfully saving archives.
  The latest run saved 788 records but had 23/25 LIVE cells (DEL–CCU T+7 and
  BLR–HYD T+30 MISSING). Daily runs on 2–4 October and archive analytics on
  4 October passed. See WORKFLOW_DIAGNOSIS.md. No source retry or alert-policy
  change was made during the investigation.

- 5 October 2026 dark theme and shared motion: all five views now use dark
  semantic surfaces, controls, dialogs, chart colors and 3D lighting. Shared
  motion includes sliding navigation, viewport reveals, coverage/bar drawing,
  row reordering, dialogs and accordions, with a site-wide pause and device
  reduced-motion support. Gujarat/Kutch's schematic coast is shared by SVG
  and WebGL, filled continuously and fitted within 320–1920px viewports.
  The 3D scene persists through filters without stale fares/indices and
  restores keyboard route focus. TypeScript/build and read-only browser/motion
  suites passed, including automated WCAG checks and controlled request delays.
  The lazy Three.js/ECharts size advisories remain; physical-GPU smoothness,
  screen-reader testing and hosted Core Web Vitals remain unmeasured.

- 5 October 2026 motion implementation: the overview now includes an actual
  Three.js WebGL2 scene with 234 instanced beveled map tiles, staged assembly,
  animated route arcs and symbolic flight markers, orbit interaction and
  reversible layer separation. Real WebGL browser checks passed for replay,
  pause/RAF suspension, orbit/reset, context loss, keyboard fallback, reduced
  motion and 320–1920px overflow checks. Scene screenshots were inspected.
  Data contracts, observations and statistical methodology are unchanged.
  The dynamically loaded scene adds a roughly 150kB gzip chunk; physical GPU,
  hosted performance and screen-reader checks remain outstanding.

- 5 October 2026 frontend verification: TypeScript/production build passed;
  read-only browser checks passed for filters, sorting, scoped CSV exports,
  quote inspection, historical gaps, 320–1440px layouts, automated WCAG A/AA
  checks, dialog focus cycling/restoration, skip links, command keys, offline,
  partial data and refresh/error recovery. All seven backend regression tests
  passed using an isolated temporary test directory. Desktop and mobile
  screenshots were inspected. The existing ECharts bundle-size advisory remains;
  hosted Core Web Vitals and physical-device/screen-reader testing are unmeasured.

- Seven foundation, import, index, and adapter checks pass.
- The frontend production build succeeds.
- The local API returns 31 index points from 2,325 labeled demo observations.
- Desktop and mobile dashboard previews were inspected.
- GitHub Actions run `36539188335` completed successfully after restoring the 842-record archive; it checked 25/25 cells with live fares and zero source/parser failures. This run reused same-day observations and did not query the fare source.
