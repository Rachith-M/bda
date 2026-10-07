# Night departure: opening animation research

## Current cinematic loader (ADR-029)

After requesting a dedicated loading screen, the user explicitly asked for a
longer and much more complex sequence. The implementation is now a 9.4-second
perspective film in `DepartureCinema.ts`, with five stages, cached light/cloud
sprites, a moving atmospheric horizon and the existing reference India geometry.
Separate readiness labels remain truthful; the rail represents film time.

Additional references: [Alaris loading animation](https://www.awwwards.com/inspiration/load-animation-alaris)
for a deliberately staged opening and [Lusion Gemini](https://v2.lusion.co/work/gemini/)
for cinematic art direction. These informed the decision to build coordinated
shots instead of extending one looping effect. No source code/assets were copied.
The interpretation and aviation choreography are specific to Aerostat.

Research date: 6 October 2026. **Scope correction (ADR-028): the user intended a
fullscreen loading screen.** The current implementation is `DepartureLoader`,
with CSS/SVG aviation visuals tied to real bootstrap readiness. The in-stage
sequence researched below remains available only through explicit Replay scene.
These notes describe that earlier study rather than current automatic behavior.

Earlier implementation: ADR-027 extends the ADR-026
coastline/surface assembly with Night departure. The notes below retain the
research rationale; completed verification is recorded in PROJECT_STATE.md.

## Recommendation

Build a short, real-time aviation sequence inside the existing introductory stage.
Runway lights establish perspective, a luminous thread rises into a configured
route, and the complete India surface resolves under it. Finish at the existing
dashboard composition with the same canvas, camera and calibrated geography.

The visual centerpiece is continuity between the runway and connection. Treat the
runway as a stylized setting, not a modeled real airport or observed flight. Keep
research figures immediate and unchanged. Preserve the five-page composition.

## Visual sequence

These are prototype timings in active animation time, not measured performance.

| Time | Picture | Transition |
| --- | --- | --- |
| 0-0.65 s | Dark runway, white light cores, soft warm reflections, restrained horizon haze | Lights resolve at different apparent depths; avoid flashing |
| 0.65-1.45 s | Perspective lifts; a luminous thread curves upward | Track one thread continuously into a configured connection; other runway lights recede |
| 1.45-2.45 s | Full India coastline and metal surface emerge below | Reuse the geographic mask and airport coordinates; reflections reveal the material |
| 2.45-3.2 s | Camera and light arrive at the normal dashboard state | Typography resolves with transform/opacity; enable ordinary orbit and hover behavior |

Use white runway-edge light cores rather than interpreting all-amber rails as a
real lighting layout. Amber can remain in the surrounding artistic reflections
and route accent. FAA documentation describes white edge lights with specified
yellow caution areas and directional green/red threshold/end lights. This is a
visual reference, not a claim of modeling an Indian airport's installation.

## Relevant references

- [Immersive Garden: Longines Spirit Zulu Time](https://immersive-g.com/projects/longines-zulu-time)
  documents aviation storytelling through editorial layouts and interactive 3D.
  Its case study supports the thematic direction; it does not disclose the exact
  animation implementation proposed here.
- [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html)
  supports repeated geometry/material with different transforms to reduce draws.
- [Three.js CubicBezierCurve3](https://threejs.org/docs/pages/CubicBezierCurve3.html)
  supplies sampled three-dimensional curves for the light thread and camera path.
- [Three.js BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html)
  supplies explicit draw ranges and reusable vertex attributes.
- [Three.js WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)
  documents shader precompilation, renderer statistics and drawing-buffer sizing.
- [Three.js post-processing](https://threejs.org/manual/pages/how-to-use-post-processing.html),
  [bloom](https://threejs.org/docs/pages/UnrealBloomPass.html) and
  [color management](https://threejs.org/manual/pages/color-management.html)
  explain the additional render targets/passes and final color conversion involved
  in a bloom pipeline.
- [web.dev: high-performance CSS animations](https://web.dev/articles/animations-guide)
  recommends transform and opacity for ordinary interface motion.
- [MDN: reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)
  and [sessionStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage)
  inform preference and per-tab session behavior.
- [FAA: airport lighting](https://www.faa.gov/air_traffic/publications/aim_html/chap2_section_1.html)
  informs the runway-light reference described above.

## What the existing project already provides

`frontend/src/AtlasRenderer.ts` owns one persistent WebGL renderer, an active-time
clock, asynchronously compiled materials, actual connection curves, airport
markers, pause/visibility gates and responsive pixel-ratio caps.
`LiquidSurface.ts` supplies the reference mask, coastline reveal and traveling
material reflection. `Atmosphere.ts` already supplies an inexpensive background
shader. `AtlasExperience.tsx` owns replay, viewing modes and session preferences.
`SceneTransition.ts` provides the live chapter reveal; it should remain a separate
navigation effect rather than becoming the opening's geometry-morph mechanism.

No graphics framework migration or new graphics dependency is necessary for the
proposed base sequence. This is an engineering assessment, not a benchmark.

## Engineering approach

1. Introduce a small opening module driven by the existing renderer clock. Use an
   explicit phase/progress model so pause, replay and skip can resolve every
   participating object to a consistent state.
2. Batch runway light cores into instanced geometry and their soft halos into a
   shared quad buffer. Start with a procedural ground reflection and shallow haze.
   These are controlled approximations; they do not simulate volumetric atmosphere
   or physically reflected light. Avoid one dynamic point light per runway lamp.
3. Resample the runway thread and destination connection to matching vertex counts.
   Blend their positions with one shared progress value. The final positions must
   equal the existing calibrated route curve, including its group transform.
   Fade peripheral runway lights separately; do not deform India's geography to
   force a morph. An unavailable scope resolves to the coast without suggesting
   observed flight activity or displaying a fabricated fare.
4. Compute the final camera with the existing full-coast fitting. Blend opening
   position, orientation and off-center projection toward that exact destination.
   The current `fitCoast()` writes the camera and view offset every rendered frame:
   adding a competing camera tween would be overwritten. Resolve the fitted
   destination first, then apply the opening blend through one camera owner.
5. Ease camera velocity to zero at handoff and enable pointer/orbit input without
   a positional reset. Explicit user interaction should finish the opening and
   return control immediately. Suppress automatic pointer/scroll influence while
   the opening camera owns the shot.
6. Retain the current immediate HTML/SVG loading composition during shader setup.
   Start the sequence when its materials are ready; no artificial progress counter
   or fixed wait before the application becomes usable.

## Rendering decision

Prototype direct rendering with localized halos first. Compare this with optional
selective bloom only if the light-thread image lacks depth. Bloom involves extra
render targets and blur passes; it is not a free improvement. If introduced,
validate final tone mapping and color conversion as a single consistent pipeline,
plus framebuffer chapter capture and transmission materials. Measure the new
GPU cost on actual hardware before adopting it.

The initial prototype should use a static camera-relative background and modest
transparent coverage. Large overlapping transparent haze/reflection planes can
increase fragment work even when the number of draw calls is low.

## Interaction and responsive behavior

- Run automatically once per tab session on the overview. Store completion/skip
  in a versioned, namespaced session key; handle unavailable storage gracefully.
  Direct links to other views open those views immediately.
- Provide a keyboard-accessible Skip intro button and retain Replay. If Skip has
  focus when removed, restore it to a stable scene control without stealing focus
  from another control the user already reached.
- Site/device pause and reduced motion use the complete static dashboard state
  on initial entry. Pause during an active sequence preserves the current stage;
  Skip, navigation, route selection and manual orbit remain explicit exits.
- Hidden/offscreen states suspend active animation time rather than advancing
  unseen or catching up with a large jump on return.
- Keep the existing mobile content arrangement. Adapt the opening camera path and
  thread curvature to the reserved map area. Preserve the complete coast and
  islands once the geographic reveal starts. Resize can resolve directly to the
  fitted dashboard if continuity cannot be maintained without a camera jump.

## Prototype acceptance criteria

- Review video/frame captures of the runway, lift, morph and handoff on desktop
  and mobile. A moving prototype is necessary to judge the visual idea.
- Check that the terminal thread joins the existing route without a pop and the
  last opening frame matches the first interactive camera/projection/material state.
- Confirm Skip and all explicit exits at every phase, including during a pending
  API response. Data loading must never be gated by the animation.
- Verify repeated replay, rapid navigation, resize, session refresh, storage
  failure, pause/resume, reduced motion and WebGL failure/retry.
- Preserve geometry overlap, Gujarat, the northeast and islands. Extend existing
  isolated browser suites; never use the research store for generated fixtures.
- Measure frame times, draw calls, texture/geometry counts and repeated-replay
  resource stability. Keep existing pixel-ratio caps initially. Device performance
  and the proposed opening's visual quality remain unmeasured until prototyped.

## Implementation outcome

`frontend/src/NightDeparture.ts` implements the runway through a procedural
perspective floor and 80 instanced lamp quads, with localized white cores and warm
halos. A reusable strip blends runway coordinates into the current calibrated
route projected through the actual fitted camera/world matrix. The existing camera
owner supplies geographic reveal framing; analytic runway perspective supplies
the lift. This avoids a competing camera tween or a projection reset at handoff.
The ordinary caustic/particle study fades back in as India resolves.

Three opening draws become invisible after completion. No bloom pipeline or
graphics dependency was added. The 3.2-second active-time sequence is per-tab
session on Overview with Skip/Replay, explicit exits and reduced-motion behavior.
`check:departure` verifies visible runway pixels, route availability, session
behavior, keyboard focus, every Skip phase, stable replay resources, navigation,
mobile targets, delayed/missing data and unavailable storage. Captures and software
WebGL checks are distinct from unmeasured physical-device frame rates.
