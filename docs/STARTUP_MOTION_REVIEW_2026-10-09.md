# Startup motion review: 9 October 2026

The user reported that initial animations felt out of place. This is a focused
startup correction, preserving the established dark aviation observatory and
the requested substantial loading film.

## References and observations

- [Lusion's Oryzo UX/UI notes](https://blog.lusion.co/oryzo-bts-part-3-7-website-ux-ui-and-illustrations)
  describe seamless transitions and quiet interface design supporting the subject.
  Adapt that principle, rather than borrowing a palette or adding effects.
- [Creative Moon's shared-transition study](https://www.creative-moon.com/stories/page-transition)
  uses the same gesture across loading/navigation. The published explanation is
  useful evidence for continuity. Its article was inspected live; the linked demo
  was unavailable through the browser's URL policy, so no exhaustive live-demo
  motion analysis is claimed.
- Local startup was inspected in the connected browser and captured in the
  repository's deterministic film regression. A 1271x587 window exposes the
  important failure: the dashboard canvas is mostly below the fold. Projecting
  its snapshot from the film center toward the real canvas moved the atlas out
  of the viewport. A large wordmark rose in, then disappeared during this
  projection, followed by a separate clipping curtain. These gestures competed.

## Correction

Preserve the runway lighting, atmospheric climb, shared-reference India reveal,
configured route identities and five-stage 9.4-second active clock. Remove the
standalone S-shaped light thread and mechanical iris. Hold the atlas in place
through the terminal composition. Put the wordmark above it at the same anchor
as the preceding captions. Drive both text opacities from the film clock, without
independent CSS text animation, changing top offsets or staggered letter rotation.

Use one 650ms opacity dissolve when readiness and film completion permit entry.
It has no clipping, scaling or translation. Remove `SceneHandoff.ts` and its GPU
readback/temporary image; keep the real workspace settled and stationary behind
the film. Local/site pause, hidden-document suspension, resize, Escape/Enter,
actual data/scene readiness, pending/error recovery and reduced motion remain.
The rest of the website, including manual Replay scene, is unchanged.

The user subsequently requested the Aerostat wordmark animation back. Its
original rising/rotating letter entrance, 45ms stagger and easing are restored
at the fixed anchor. The CSS timeline stays paused and its delay follows the
active film clock, preserving mid-reveal pause/hidden behavior. The stationary
atlas/dissolve and other corrections remain. Static/reduced motion settles the
letters immediately. The film regression inspects actual staggered glyph poses
and freezes them mid-reveal.

## Verification

`check:cinema` now verifies shared text/pixel pause, fixed caption/wordmark anchors,
a short-screen terminal hold after delayed data, an actual intermediate-opacity
exit with no clip/transform and unchanged workspace bounds. Existing checks cover
the five distinct rendered shots, active time, mobile layout, skip/focus, Canvas
failure, reduced motion and covered GPU pause/resume. Supporting regression
results: TypeScript/production build plus cinema, loader, departure, choreography,
observatory and motion suites passed. Desktop/mobile/short-window captures and
the live startup were inspected. Existing lazy chunk advisories remain; no new
physical-device or hosted Web Vitals performance claim is made. No third-party art,
motion implementation, package, audio or backend change is incorporated.
