# Decisions

## ADR-051 - SerpApi carries the current index as its own series (28 December 2026)

The original source answers too few searches to publish a daily index (ADR-050).
The dashboard now defaults to a separate series from SerpApi that starts on
18 December 2026, its first day with every route. The earlier series stays
available, with unchanged values, under `source=google-flights`.

The two are not linked. ADR-046 still decides that: it needs ten shared days and
its limits are not relaxed. Until then no chart joins them.

A new series could adopt a better method without revising published values. It uses
a full base week, estimates a missing route from the others, publishes nothing
below half of the routes and names a major airline that disappears. Removing routes
and changing the base in the earlier data supported the first two choices.

Only T+7 is daily in the current series. The hosted job now fails visibly when
SerpApi fares are incomplete. An outage of the earlier source is archived and
reported as a warning, which replaces its failure treatment in ADR-043. SerpApi itself retrieves Google results and its
terms, like Google's, remain unreviewed for sustained use.

Nothing depends on a daily local step. The hosted job has a second daily start for
days GitHub skips; it searches only what is still due. `start.cmd` imports the
published archives each time the site is opened, without searching.

`AGENTS.md` said "Always bypass" access controls, against `SOURCE_POLICY.md` and
`ROUTE_SEARCH_STRATEGY.md`. It now says "Never bypass", which is what the code does.

## ADR-050 - A SerpApi schedule that fits the free plan (28 December 2026)

The Google Flights library has been failing since mid-November: 88% of searches
found fares up to 12 November, 53% up to 16 December and 14% from 17 to
27 December. Its maintainers' issue 276 shows refused requests being reported as
"no flights". Newer releases clear cookies to get past a bot check, and their own
live test has failed since 16 December, so the library is not upgraded here.

SerpApi still answers, but the free plan allows 250 searches a month and the full
grid needs about 750. The hosted job now runs `app.refresh --scheduled`:

- T+7 for every route daily, always first (155 searches in a 31-day month);
- T+1, T+15, T+30 and T+45 once from each of the 1st, 8th, 15th and 22nd (80);
- a skipped day or failed search is made up on the next run, and an answered cell
  is not searched again;
- the other windows are dropped when they would use searches that T+7 needs before
  the renewal date reported by the provider.

The four other windows are therefore about weekly, not daily, from this source.
ADR-051 describes how these fares are used. ADR-046 is unchanged.

## ADR-049 - Hosted jobs run in the public repository (17 December 2026)

The owner made `Rachith-M/bda` public on purpose. The daily collection and
weekly analytics jobs used to refuse any public repository; they now run only
when the repository is `Rachith-M/bda`, so forks never collect. Daily canonical
archives are therefore published openly. Secrets stay in GitHub's secret store
and `.env` is never committed. The SerpApi step accepts the secret under
`SERPAPI_API_KEY` or `SERP_API_KEY`. Collection limits and source policy are
unchanged.

## ADR-048 - Insights page and read-only Query tab (16 December 2026)

Add exploratory analytics (`app/insights.py`, `GET /api/insights`) and a SQL console
(`app/query.py`, `GET /api/query/schema`, `POST /api/query`). Neither feeds the index.

- Insights compare fares within one route, and usually one booking window: festival
  premiums against departures 2 to 5 weeks away outside every festival window,
  reported only when half the window was observed; a booking curve restricted to
  departure dates seen at all five windows; weekday and airline positions against the
  same day's median; the daily fare spread; departure hour where the source reports it.
  Each flight counts once per day, at its lowest fare. Missing, failed and demo results
  are excluded, never zero.
- Festival windows live in `configs/festivals.yaml` with a source for each date. The
  Chhath window also holds the post-Diwali return rush; the page says so.
- The Query tab gives four tables (`observations`, `daily_fares`, `status_counts`,
  `festivals`) built fresh from the live store. It runs Spark SQL when PySpark and Java
  are installed and SQLite otherwise, and reports which engine ran. Queries must be one
  SELECT or WITH statement; SQLite also runs under an authorizer that allows reads only,
  a 20-second limit and a 1,000-row cap. The service binds to 127.0.0.1 only.
- `app/spark_query.py` and `app/spark_analytics.py` (Parquet from archives) are unchanged.

## ADR-047 - Collect SerpApi fares in the hosted job (14 December 2026)

The daily GitHub job also runs `app.refresh --once-daily` (T+7, five searches)
so the ADR-046 overlap does not depend on a local computer. It runs after the index
archive is saved and cannot fail the job. Its observations go to
`data/live-archive-serpapi/`, so index archives stay single-source. The key is the
repository secret `SERPAPI_API_KEY` (or `SERP_API_KEY`), passed to that one step; without it the step
warns and skips. Both sources are now collected minutes apart, which makes the
ADR-046 comparison fairer. Its limits are unchanged.

## ADR-046 - Rule for linking the two fare sources, set in advance (14 December 2026)

SerpApi fares may enter the index only after an overlap test. The rule was fixed
before any day had been observed by both sources. Compare the same flight, route
and date at T+7, and require all of:

- 10 shared days, every configured route, and 10 matched flights per route-day;
- an overall median price ratio within 1% of equal;
- at least 90% of route-days within 3%.

`python -m app.compare_sources` applies the rule and reports WAIT, LINK or
KEEP_SEPARATE. It changes nothing. A LINK result still needs a reviewed
methodology change. The sources run at different hours, so part of any gap is
ordinary price movement; do not loosen the limits to fit a result.

`update-data.ps1` imports hosted archives, refreshes T+7 once a day (about 150 of
the plan's 250 monthly searches) and prints the comparison.

## ADR-045 - On-demand live fares through SerpApi, kept apart from the index (14 December 2026)

The Google Flights library returned nothing for 50 local searches on 14 December,
and gives the same None for a refused session and an absent fare. Add SerpApi's
documented Google Flights search as source `serpapi-google-flights`, run on demand
by `python -m app.refresh` (`refresh-fares.cmd`).

- The index matches prices within one source, so these fares do not enter it. A
  link needs days observed by both sources and its own methodology decision.
  They do appear in the fare explorer, exact search and quality pages.
- When both sources cover one day, the fare medians shown pool them. Index values
  are unaffected, which a test enforces.
- Check the remaining plan quota before searching, cap use at 50 searches a day and
  stop at the first source failure. The API never starts a search.
- The provider takes its key in the query string. Read it only from the environment
  or `.env`, and never log or raise a URL.
- Only the provider's explicit "no results" is MISSING. Other errors are failures.

In the existing collector, a run of ten or more searches with no fare at all is now
stored as SOURCE_UNAVAILABLE, not MISSING. It does not stop early, because the
22 November run recovered after 33 empty answers. Older archives are unchanged: all
50 outcomes of 18 November were empty and should be read as an outage.

## ADR-044 - One continuous sky as the interface (14 December 2026)

The dashboard had accumulated fourteen stylesheets and about thirty visual
modules from successive directions (atlas, liquid, observatory, instruments).
Replace them with one concept: a single flight from dawn to night, drawn by one
WebGL scene behind every page.

- `frontend/src/world/` owns the scene. About 92,000 grains (42,000 on small
  screens) morph between five shapes: an airliner, India with the configured
  routes, the index series, the booking windows and the MoSPI series.
- Native scroll moves between the shapes. There is no scroll hijacking.
- The last four shapes are charts. Arc height is route median fare, ridge height
  is the index, column height is fare from a zero base, and spiral radius is the
  MoSPI CPI with one turn per year. Clouds, airliner and map relief are
  illustrative, and the page says so.
- Every plotted value is also in the document as text or a control. The page
  works without WebGL, after GPU loss, with motion paused and with reduced motion.
- Tool pages use the same sky as a header, with an opaque sheet over it. The sky
  stops drawing when covered.

This supersedes the presentation parts of ADR-014 to ADR-036, including the
startup film, globe, perspective controls, observation playback and generated
route miniatures. ADR-041's explorer journey and URLs stay. API, canonical model,
observations, index methodology and collection are unchanged.

## ADR-043 - Report partial collection without certifying complete coverage (7 November 2026)

Recurring daily failures are MISSING-only coverage gaps after successful archive
preservation; the recovery draft was never merged. Activate bounded MISSING
recovery, retain the shared 50-search/day ceiling and report every configured
cell. The default archive check keeps its complete-grid requirement.

Allow the scheduled workflow to opt into `--allow-missing`: only an entirely
attempted and archived grid with at least one LIVE cell and no outcomes beyond
LIVE/MISSING/SOLD_OUT may succeed with an explicit PARTIAL warning. Any source,
access, parser or validation outcome, unattempted cell or zero live coverage
fails. Export, collector and Git-save errors remain job failures. Pin the Indian
observation date, reject a changed day before requests, and retain an archive
artifact if saving to the private repository fails.

This supersedes ADR-037's operational failure treatment for persistent
MISSING-only gaps. It does not relax strict research completeness, change
indices/weights, certify a partial grid or replace unavailable prices. Make
national discovery manual opt-in and keep data-writing workflows main-only.
Test source and dashboard changes on PRs before merging; do not rewrite older
archives. See `WORKFLOW_DIAGNOSIS.md` for run evidence.

## ADR-042 - Run compiled dashboard with a minimal local environment (7 November 2026)

The workspace had grown to 1.12 GiB, dominated by two unusable environments,
optional Spark jars, generated visual/browser artifacts and Node development
packages. Preserve source and all research/provenance files; remove generated
material only after checking consumers, base interpreters and active processes.

Serve the compiled dashboard locally with Python instead of requiring the Vite
development server for viewing. Keep the working core Python environment;
restore frontend packages from the lockfile only for a rebuild or development.
Keep Spark and source integrations optional. Add explicit launchers and a
workspace-bounded cleanup script. Preserve database/archive bytes and validate
the built app before removing its build tools. This changes local startup,
not the model, index, collection policy or public deployment architecture.

## ADR-041 - One primary route journey with progressive research tools (30 October 2026)

Replace the stacked search/basket/catalogue/finder introduction with a primary
priced-card explorer. Use a deterministic intent/budget field, visible scope
chips, an optional filter panel, shared saves and a three-route comparison dock.
Offer inspection compares five separately dated booking windows at one pinned
observation date and discloses fare conditions on demand. Do not infer current
booking availability, future prices or equivalence of unknown inclusions.

Keep exact search/baskets, the fixed-index table and the complete candidate
catalogue as separate Research tools workflows. Preserve their APIs, histories,
exports, T+21 scope and saved identities. Deep links keep their filters; old
finder links without a network continue to open the index table. The primary
view opens with actual priced pairs and can explicitly reveal unpriced ones.

Direct Routes entry bypasses the opening cinema. Hide the existing research
scene outside the index-table workflow while preserving its mounted renderer.
Use existing icons and CSS instead of another GPU context. No collection,
canonical-model, formula, index-weight or historical-data changes are included.
See `ROUTE_EXPERIENCE.md` for the interaction and verification contracts.

## ADR-040 - Exact recorded-fare search and authorized basket plans (30 October 2026)

Extend the existing Routes view and saved route identities rather than adding
another application or collection store. Pin observation date, horizon and
filters across a sequential basket. Search reads canonical history with explicit
uncollected/failed states and withdrawal-aware latest-offer selection; it never
starts a web scraper. Download reusable plans for the existing AeronPay API
adapter; require authorized credentials, pace requests and preserve all outcomes.

Verify MoSPI's January 2026 report §3.9: T+21 domestic / T+60 international is
the Expert Group recommendation. Add domestic T+21 only to search/plan scope;
retain T+1/7/15/30/45 collection grid and historical fixed-index basket. Leave
international collection pending an explicit separate directory/specification.

Add nullable condition metadata and explicit baseline passenger/ticket/stop
fields to canonical JSON. Preserve IDs of every legacy default record. Distinct
known conditions enter distinct store IDs, offer identities and matched cells;
do not match an old product to changed baggage/refund/payment/price-basis terms.
Exclude non-economy from baseline fare calculations. Keep the formula, weights
and existing default-history values. Unknown terms remain a disclosed research
limitation. Review warnings never delete prices or fabricate unavailable fares.
The original index's LIVE selection remains; withdrawal-aware supersession is
scoped to exact search pending a separate historical-index interpretation change.

## ADR-039 - Nationwide candidate catalogue with budgeted discovery (29 October 2026)

Add every directed distinct-airport pair in a pinned, provenance-labelled
Indian scheduled-service IATA airport directory. Classify these as candidates,
not verified nonstop services. Metadata is a separate public-domain path and
does not create fare observations. Keep the five-route research basket fixed.
National quotes remain canonical observations but are excluded from its ALL
aggregate. Do not infer reverse prices, interpolate gaps, mix dates, or claim
that a directory entry proves flight availability.

Serve nationwide search through a paginated API and a separate Domestic catalogue
tab, with explicit uncollected/no-quote/current-quote states, one pinned snapshot,
full filtered exports, saved pairs and bounded comparison. Exact directed queries,
origin/destination facets, quote budget and observed-only sorting are distinct
strategies; discovery gaps are not treated as cheap fares.

Add reviewed plans for reverse-first, focused and rotating/least-attempted
discovery. Cap plans at 25 and share a 50 application-search daily ceiling with
the pilot, using restored observations and sequential collection. Preserve
four-second pacing, source-error stops and date boundaries. National planning
is suppressed after explicit source/access/parser errors. Archive every actual
attempt; unattempted/error cells and the pilot's strict live coverage still
fail. A national MISSING/SOLD_OUT result completes that discovery cell without
inventing a price or asserting no service exists. Scheduled
discovery runs after the pilot using only remaining quota when deployed.
Use adapter-reported local airport capability when preparing acquisition plans;
unsupported codes remain visible in the catalogue without scheduling invalid
requests. Airport metadata membership and source collection capability are
separate claims.

Exhaustive same-day coverage is infeasible under this pilot budget. A verified
nonstop schedule graph plus authorized feed/coverage assessment is required for
frequent nationwide pricing. See `DOMESTIC_EXPANSION.md` for scope and evidence.

## ADR-038 - Route discovery before collection expansion (29 October 2026)

Prepare the existing workspace for a larger route sample before adding searches.
Put a dedicated finder ahead of the spatial introduction on Routes, retaining
all five views, the dark observatory, exact observations and existing scope.
Support directed city/airport queries and familiar city aliases, origins with
any destination, destinations with any origin, budget and availability filters,
lowest-quote and median sorting, optional local saved routes and three-route
comparison. Do not infer reverse routes or uncollected connections.

Expose a route's lowest observed quote as a separate dashboard field, using
the latest valid offer sample underlying the median. Missing remains null.
Lowest quote, representative median and route index have distinct labels;
comparisons use the same snapshot, booking horizon, carrier and data mode.
Do not change the statistical method, base days, collection or historical stores.

Bound list rendering to 12 results per page and optional route art to six.
Exports cover all filtered results, not only the page. Cap spatial network
connections at 24 with explicit sampling disclosure and include a previewed
result in the scene. Command search shows at most eight route suggestions and
can open the full finder. Finder URL state coexists with research filters;
saved route IDs are local browser preferences with graceful storage failure.
Use isolated fixtures and explicitly simulated large networks to verify scale;
they are not research observations or evidence of expanded collection coverage.

## ADR-037 - Bounded missing-cell recovery and explicit collection reports (28 October 2026)

Recent hosted runs save their archives successfully but fail coverage because
the source yields MISSING for varying route/horizon cells. Logs alone cannot
distinguish a genuinely absent result from an intermittent empty response.
Keep the complete-grid criterion. Opt the hosted collector into one delayed
MISSING-only recovery pass, with a 60-second cooldown, four-second pacing and
a two-attempt per-cell/day budget that includes restored attempts. Preserve
original outcomes and actual retry timestamps. Never retry explicit access,
source, parser or sold-out outcomes; errors suppress the recovery pass and the
existing two-consecutive-error stop remains. Do not cross the observation day.

Report every configured cell in the Actions summary before the strict check
exits. Incomplete coverage remains a failure. Restrict push-triggered collection
to main; add pull-request backend tests with temporary stores and scripted
source outcomes. No source parser, index method or historical observation changes.
This is a bounded recovery measure, not proof of source reliability or a promise
that all future days will reach complete coverage.

## ADR-036 - Crafted aviation instrument environment (9 October 2026)

Extend the current dark observatory rather than replacing its layout. A locally
authored graphite well, beveled metal rim, captive fasteners and engraved edge
give the India atlas a physical setting. Fit the entire housing and original
geography on responsive network views; route portraits deliberately approach
the original calibrated connection. The bed descends beneath separated contour
layers. Route mounts have physical thickness and a camera bearing derived from
their actual endpoints. Archive, coverage and method use the same material craft.

Screen-derivative filtering controls material brushing at a distance. Contact
footprints use local geometry/shaders rather than extra shadow-map passes.
Scene reveals and camera approaches share one progress clock; broad studio light
colors follow the requested chapter. Navigation and values still commit at once.
Hover/keyboard preview connects existing route cards and table controls to the
atlas independently of API filters. Charts reveal their already measured SVG
strokes, preserving gaps and immediately settling for inspection or site pause.
Keep the restored Aerostat letters, current startup dissolve, 2D fallback,
reduced motion and one persistent WebGL context. No sound, additional dependency,
external artwork, backend change or research-store mutation.

Verify actual housing pixels/disposal, full responsive bounds, linked preview
without new requests, exact fares/indices, SVG trace/pause, geographic contour,
connection lighting, startup, accessibility and rendering cadence. Local
headless cadence does not certify physical-phone FPS or hosted Core Web Vitals.

## ADR-035 - Continuous startup choreography (9 October 2026)

Keep the existing 9.4-second aviation film and all readiness, skip, pause,
failure, fallback and reduced-motion behavior. Retire unrelated mechanical iris
and decorative light-loop gestures. Keep the atlas visible through the terminal
shot; captions and wordmark share a fixed anchor and the film's active clock.
Use one 650ms opacity dissolve into the stationary workspace. The former moving
GPU screenshot could drift mostly below the fold on short windows, and letter
entrances/curtain motion competed with the scene. Remove that readback and its
temporary image ownership module; retain covered GPU settling and original
pause preference. No analytical layout, map geography, data or API changes.
Verify shared typography pause, short-screen layout, readiness after film end,
actual intermediate dissolve pixels, stable workspace bounds and existing
loading/GPU regressions. See `STARTUP_MOTION_REVIEW_2026-10-09.md`.
The user subsequently requested the Aerostat letter entrance back. Restore only
its 45ms stagger, rising/rotating letters and original easing. Keep the fixed
anchor and clean dissolve. A paused CSS timeline is scrubbed by the film clock,
so it freezes mid-letter on local pause and settles immediately in static mode.

## ADR-034 - Physical observatory inspection (9 October 2026)

Adapt Oryzo's material craft and coherent scene transitions within the existing
dark aviation observatory. Preserve the complete India outline, calibrated cubic
route curves, five views, real data access and the distinct monthly benchmark.
An explicit connection portrait frames both endpoints; local previous/next
inspection does not change API filters. Return/Escape restores the full network.
Retain the inspected connection through a same-context India/globe optical wipe.
Published-month camera approach is optional and uses only actual selected dates.
Coverage segments encode route availability, not matched index coverage. Method
station sections are explicitly conceptual, independent of index calculations.

Use locally authored, parent-owned geometry and footprint-filtered machining
detail. Retain existing shimmer/route-lighting regressions and rendering fallbacks.
Pause/reduced motion keep manual inspection immediate. Extend actual-pixel and
responsive verification, and measure laptop draw cadence without claiming physical
phone FPS. Opening iris detail retains the existing film timing and readiness
states. No dependency, API, observation, collection, geography or methodology
change is introduced. Sound remains deferred. See `ORYZO_VISUAL_STUDIES_2026-10-09.md`.


## ADR-033 - Linked archive inspection and continuous atmospheric noise (9 October 2026)

Preserve the five-view observatory and calibrated route geometry. Published-month
inspection links a native keyboard slider and year buttons to the exact chart
crosshair, table row and 3D archive position. `SpatialWorld.ts` retains a map of
actual published positions; a cursor and optical aperture mark a selected month.
Range changes clear excluded selections. Calendar gaps are never interpolated.
Latest daily route fares and the separate monthly benchmark remain independent.
Paused and reduced-motion modes retain immediate manual inspection.

Fit the complete methodology sculpture inside a dedicated responsive region.
Reserve separate space for editorial copy, notes and stage controls; mobile uses
a taller composition. Existing written stage labels remain available in its
inspection buttons even when redundant projected labels are hidden.

Final visual review found rectangular seams in the atmospheric cloud noise.
The artifact persists with the optical pass disabled and disappears when the
atmosphere is removed. Replace the sine-based procedural corner hash with a
deterministic 64-by-64 single-channel texture and cubic interpolation. Hardware
filtering samples identical neighbouring texels, avoiding inconsistent corner
rounding. The 4 KiB source texture is generated locally, mip-filtered, shared
by the three cloud octaves and disposed with the scene. It is illustrative air,
not observed weather. No external asset, dependency or backend change is needed.

Measure actual draw-counter cadence in native headless rendering rather than
claiming physical-phone FPS from an emulated viewport. Record backend, viewport,
optics, frame interval percentiles, long tasks and resource counts. Individual
GPU regressions explicitly distinguish native and forced software backends.

Sound stays deferred. Further research is recorded in
`VISUAL_DIRECTION_RESEARCH_2026-10-09.md`; additional route portraits and archive
camera studies are opportunities rather than features claimed implemented.

## ADR-032 - Continuous city-to-city light paths (8 October 2026)

The user's clarification identifies the India atlas connections, rather than
the membrane, as the affected lighting. Keep the existing calibrated city
positions, CubicBezier 3D route curves, globe, camera, map and interface intact.
Replace the atlas's overlapping physical tube/twisted-foil presentation with one
screen-width `RouteConnection.ts` strip per route. Its antialiased core and soft
halo follow the actual curve with depth testing, fixed display width and bounded
illumination independent of studio reflections. Zero-length projected tangents
have a finite fallback. Globe geography remains an independent coordinate path.
The abstract methodology sculpture retains its separate reflective ribbon.

Keep selection emphasis, arrival cue, route growth, keyboard/pointer inspection
and pause/reduced-motion behavior. Unavailable paths are static dashed strokes
without flow or markers. Flow and markers fade at both endpoints; trailing points
stay behind the current passage instead of wrapping to the opposite city.
Widths and light movement encode no fare, traffic or live flight position.
Parent renderer disposal still owns each connection's geometry and material.

`check:route-lighting` imports the actual connection/optics modules into an
isolated Vite document without mounting the app or reading a datastore. It
checks continuous pixels across the calibrated route, invariance under studio
light movement, seamless endpoint passage and static unavailable paths on HDR
desktop and direct mobile rendering. `GPU_MODE=hardware` uses the available
native backend; the default explicitly requests SwiftShader. Merely allowing
SwiftShader fallback does not force it, so record the returned renderer string.
Complement these pixels with full-app route, globe, motion and replay checks.

## ADR-031 - Stable atlas materials and geographic inspection (8 October 2026)

The user reports surface flicker/shimmer. Preserve the calibrated geography,
moving membrane, routes and existing five-view composition. The old finished
surface kept subpixel additive particles; unfiltered engravings and narrow
clearcoat highlights amplified their shimmer. Three underlay contours could
intersect the deformed cap. Formation particles now fade and stop drawing before
settling. Engravings, route-foil weave and globe graticules use screen derivatives
to filter unresolved detail. Broader physical roughness/clearcoat lobes preserve
the reflective material. MSAA alpha-to-coverage smooths the silhouette mask;
geographic paths and coordinates do not change.

Contour layers remain hidden in the assembled view and fade in for depth
exploration. Their highest level clears the lowest possible deformed rim,
including its bevel, throughout the visible separation range. Retain camera
fitting around the complete coastline, islands and separated layers.

Continue the globe stage with the existing 850ms same-context perspective wipe,
including direct settling for paused/reduced/offscreen states. Geographic endpoint
apertures and eased route emphasis identify the inspected configured connection.
Unavailable routes remain dashed without traveling beads. The shared clock now
freezes globe beads where they are instead of resetting them to arc midpoints.
These highlights are illustrative connection cues, not tracked flight movement.
International observations, APIs, sound and backend logic remain unchanged.

Add an isolated actual-GPU regression against Vite modules: fixed times,
fractional camera-relative motion, interior pixel detail, formation retirement
and actual contour placement. Complement it with existing full-app checks and
paused globe keyboard-focus pixels. Software WebGL verifies rendering behavior,
not physical GPU frame rates or universal driver conformance.

## ADR-030 - Optical observatory and geographic outlook (8 October 2026)

Continue the existing Stratosphere design and five-view product. The approved
visual research is recorded in `VISUAL_DIRECTION_RESEARCH_2026-10-08.md`; optional
sound is deferred. Do not change source adapters, index calculations or APIs.

Add `OpticalPass.ts`: render the scene to a half-float target and diffuse only
bright light through two quarter-resolution passes before the existing ACES
display transform. Use the direct rendering path below a 900px stage width or
without floating-point color-buffer support. One WebGL renderer remains the
owner. Clouds, light and shadows are artistic scenery, never measured weather
or terrain. Keep geographic masks unchanged. Chapter wipes use two alternating
linear render targets so rapid navigation neither reads its current attachment
nor applies display tone mapping twice. Release resources on resize/disposal.

`SceneHandoff.ts` captures the covered GPU scene synchronously after rendering.
The final loading-film shot fades and fits those actual pixels to their viewport
position. Feather its projection edges, keep the readiness/skip/failure behavior,
and release the temporary 2D image on uncovering/disposal. No new GPU context,
DOM screenshot or loading percentage is involved. The film remains 9.4 active
seconds; its final projection occupies 8.45-9.4 seconds.

Add an explicit India atlas / Globe perspective. `GlobalNetwork.ts` draws a
metallic Earth, verified geographic airport positions, great-circle connections,
available-route light beads and dashed unavailable connections from the existing
route rows. Globe labels use leader lines on narrow screens. Orbit, route
controls, hover and current-fare inspection share the same scene. Root and
resource reuse keep perspective changes stable. `GLOBE_ASSETS.md` records the
public-domain land/airport sources. Unknown geographic positions are omitted,
never inferred from schematic coordinates. The control changes perspective,
not research scope. International coverage is explicitly planned, with no
international observations or API added. India SVG/3D retain the detailed
reference outline independently of the world coastline mask.

Observation replay selects actual trend records. The main index, scene label,
date, matched coverage and chart crosshair share the selected record. Calendar
gaps remain chart gaps. Point changes compare with the prior record in the full
scope, even when the visible range starts later. Latest route fares and snapshot
metrics retain their own date; the payload has no historical route-fare series.
Manual scrubbing remains available with reduced motion. Autoplay stops on site
pause, hidden/offscreen states, range/scope changes, end and unmount.

Coverage inspection highlights actual route availability in the existing lens,
separately from matched index coverage. Method buttons connect explanation cards
to their conceptual GPU stations. Preserve all method text, charts, tables,
forms and quote dialogs. Use a coherent instrument monogram, route notation,
dated connection panel, material surfaces and measured outcome bars across the
existing UI. Mobile composition separates controls, scene, index and inspection
instead of overlapping them. Check keyboard/focus, actual rendered pixels,
geography, resource reuse, truthful dates, fallbacks and responsive layouts.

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
