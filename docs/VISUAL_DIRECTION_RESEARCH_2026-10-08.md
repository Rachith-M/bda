# Aerostat: further visual direction

Research date: 8 October 2026. This is a design proposal, not an implementation change.

Implementation follow-up: ADR-030 applies the optical rendering, actual workspace
film projection, connection notation, typography/material refinements and linked
coverage/method inspection while preserving the current product. Replay uses
the available dated index and coverage records; historical route fares are not
in the payload and are therefore not animated or fabricated. The later globe
request adds geographic context for domestic routes with international coverage
explicitly planned. Optional sound remains deferred. See `GLOBE_ASSETS.md` for
geography provenance and `FRONTEND_DESIGN_SYSTEM.md` for controls and checks.

## Assessment of the current application

Reviewed PROJECT_STATE, FRONTEND_DESIGN_SYSTEM, OPENING_ANIMATION_RESEARCH,
the current Overview, RouteFocus and SceneTransition implementation, and saved
desktop atlas/route captures. More than 30 web searches covered experimental
studios, aviation storytelling, editorial composition, scientific visualization
and interactive worlds. Studio case studies and published stills inform the
recommendations; reference sites have not been performance-tested locally.

The current identity is already recognizable: dark aerospace lighting, an
accurately traced India outline, warm airport beacons and measured research data.
The next visual jump should come from composition, optical rendering and
coordinated interaction. Existing capabilities must not be mistaken for new
ideas: the application already has surface waves, metallic environment lighting,
route ribbons, selection camera fitting, shared GPU navigation, endpoint focus,
supporting canvas studies, shared ticket transitions and a cinematic loader.

The main opportunities are a more convincing sense of depth, continuity between
the loading film and workspace, more purposeful treatment of the supporting
panels, and a distinctive typographic identity. Preserve the current five views,
route geometry, controls and data access.

## References and the specific lesson to borrow

| Reference | Published evidence | Proposed Aerostat application |
| --- | --- | --- |
| [Longines Spirit Zulu Time / Immersive Garden](https://immersive-g.com/projects/longines-zulu-time/) | Aviation heritage combines editorial composition and interactive 3D storytelling. | Use aircraft instrument typography, route notation and carefully staged framing to give each view an authored aviation identity. |
| [Cartier Above the Clouds / Immersive Garden](https://immersive-g.com/projects/cartier-end-of-year-23/) | The case study describes procedural clouds, interactive product exploration and continuous transitions; the published still shows depth through foreground clouds and a distant horizon. | Add depth-aware haze and backlighting around the atlas; continue the loader's atmosphere into the workspace. |
| [Cellular Agriculture Society / monopo](https://monopo.co.jp/work/cellular-agriculture-society-website-redesign/) | A common organic shape appears across headers, preloader and transitions. The studio describes coordinated WebGL and interface interactions with device optimization. | Let one aviation motif connect loading, route inspection and navigation, instead of adding unrelated moving illustrations. |
| [Typography Principles / Obys](https://typographyprinciples.obys.agency/) | The project explores context, tracking, line height, font pairing and typographic contrast. | Refine headline proportions, create a custom Aerostat wordmark, and distinguish route identifiers from measured figures. |
| [NASA Eyes](https://science.nasa.gov/eyes/) | NASA presents browser-based interactive 3D tools for exploring scientific subjects. | Keep navigation and inspection useful within the immersive scene; connect camera focus, selected route and accessible details. |
| [Earth Nullschool](https://earth.nullschool.net/about) | Animated geographic exploration is accompanied by explicit scientific sources, times and layers. | Add a scrubber for actual observations, coordinated map/chart states, explicit gaps and clear timestamps. No invented nationwide field. |
| [OMEGA ClearSpace / Immersive Garden](https://immersive-g.com/projects/omega-clearspace/) | The studio documents a motion-driven, scroll-based explanation of a scientific mission. | Improve the methodology chapter by tracing an actual sample through the existing pipeline while keeping the full method available. |
| [Orano / Immersive Garden](https://immersive-g.com/projects/orano/) | Interactive wireframes and tools help explain an engineering subject. | Provide purposeful inspection modes: selected airports, the measured connection and the supporting observation details. |
| [Penderecki's Garden](https://pendereckisgarden.pl/en/about) | A virtual environment organizes a composer's archive through complementary perspectives, with explicit chapter navigation. | Give history an archival identity and spatial continuity while retaining the published chart and exact-value table. |
| [Bruno Simon](https://bruno-simon.com/) | The creative developer presents a navigable interactive world with keyboard, touch and other controls. | Borrow responsive environmental feedback and discovery, while keeping research actions directly accessible. |
| [Unseen Studio](https://unseen.co/) | The studio presents its brand/digital/motion work through a world visitors can explore. | Borrow the principle of one coherent environment. Its current site should not be assumed identical to the widely circulated 2023 version. |
| [Lowe's Innovation Labs / Locomotive](https://lowesinnovationlabs.com/projects) | An organized project catalogue presents emerging technology, with Locomotive credited for the website. | Use stronger cataloguing and editorial hierarchy in route and research panels. |

These are sources of principles. Colors, layouts, artwork and code should remain
specific to Aerostat. Some older campaign sites may have changed; the linked
studio case studies preserve the relevant work.

## Recommended direction: a cinematic aviation observatory

Retain midnight navy, titanium, warm white and amber. Develop the feeling of an
optical instrument looking across India at night: precise, atmospheric and
responsive. The geography remains the supplied flat reference, with artistic
material treatment clearly distinct from terrain or live flight tracking.

### 1. Optical rendering and composition — highest priority

Improve contact shading, reflected light, coast highlights and depth-aware haze.
Separate the near surface, route geometry and distant atmosphere through light
and focus. Add restrained bloom around bright beacons only, with crisp text and
controls. Refine camera lenses/framing rather than increasing arbitrary movement.

The existing renderer already uses ACES tone mapping, a PMREM environment and
custom materials. This is an extension of that renderer, not a replacement of
the calibrated map. Prototype one optical treatment before propagating it.

### 2. One uninterrupted opening

The loader currently has its own Canvas 2D film and the workspace has a Three.js
scene. Match the final film shot to the atlas's actual projection, light position
and selected connection. The final beacon becomes the workspace beacon as the
curtain opens. Typography should arrive around the already-visible subject.

Preserve readiness/error reporting, immediate bypass, pause and reduced motion.
More cinematic continuity should not require a longer compulsory wait.

### 3. A coordinated route inspection sequence

Existing hover/selection already highlights endpoints and fits the camera.
Extend it into a short intentional sequence: peripheral connections dim, the
chosen route acquires a traveling light, its city labels settle into focus, and
the detail panel shares that same route drawing. The fare and observations
remain available immediately throughout the motion.

Pointer hover previews light only; selecting a route commits the camera cue.
Dragging takes control immediately. Keyboard selection and touch should offer
equivalent inspection. Never simulate a real aircraft location.

### 4. A distinct typographic identity throughout the product

Create a wordmark and route notation system that belongs to Aerostat. Improve
headline rhythm, align the route pair with the selected visual, and add small
masked transitions to chapter identifiers and labels. Maintain stable tabular
figures, readable controls and immediate real values.

The present kinetic headings already exist. The improvement is stronger type
design and coordination, not another generic text-reveal effect.

### 5. Actual observation playback

Offer a timeline that moves through available observation dates. The chart
crosshair, date label, selected route and measured fare update together.
Decorative lighting can interpolate; quantitative marks should show the actual
selected record. Missing dates remain missing, with no invented price path.

This requires checking whether the existing dashboard payload is sufficient
for the chosen route/time scope. Start with the available trend data; do not
silently add a backend contract as part of a visual treatment.

### 6. Extend the visual quality into the everyday UI

Give the route rows, booking-window comparison, quality table and dialogs the
same material precision as the atlas: better typography, consistent highlights,
linked focus, smoother reordering and intentional panel entrances. Preserve
flat, comparable booking-window bars and accessible table alternatives.

Use an observation-time trace for history, a coverage inspection treatment for
quality, and a clear process sequence for methodology. The current supporting
scenes already exist; improve their relationship to their content rather than
adding another decorative object per section.

### 7. Optional sensory detail — later

An explicitly enabled sound mode could add a quiet startup texture, route
selection acknowledgement and very restrained navigation cues. Default off;
no autoplay audio. This should follow visual and interaction refinement.

## Sequence and review criteria

1. Prototype the atlas lighting, composition and one selected-route interaction.
2. Compare static desktop/mobile captures and recorded motion against the current
   version before applying the treatment elsewhere.
3. Connect the loading-film ending to that approved scene.
4. Refine typography and route/detail-panel continuity across all five views.
5. Build observation playback and improve the supporting data panels.
6. Evaluate optional sound only after the visual result is coherent.

Targets, not measured claims: stable 60fps on the test desktop, a deliberately
reduced mobile rendering tier, no accumulated GPU resources on repeated
navigation, no blocked controls during animations, and legible static/reduced
motion states. Measure frame-time variation, not only average FPS. Preserve the
single persistent GPU context, visibility suspension and input interruption.

The most promising first experiment is optical atlas refinement plus a
coordinated route inspection. It changes the site's visual character while
preserving the existing product and the user's accepted direction.
