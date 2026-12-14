# Aerostat interface system

One flight, dawn to night. The sky is the interface, and data gives it shape. See
ADR-044. The [previous system](FRONTEND_DESIGN_SYSTEM_2026-10.md) is historical.

## Foundation

- **Colour**: each chapter has its own light (dawn, day, gold, dusk, night) in
  `world/poses.ts`. Text is ink `#101a28` until dusk and warm white after, through
  `html[data-tone]`. One accent, international orange `#ff4413`, marks the current
  selection and recorded routes. Use `--signal-text` (`#bd2f07`) for orange text on paper.
- **Type**: Archivo for headings and amounts, using its width axis; B612, drawn for
  cockpit displays, for reading and labels. Nothing below 12px.
- **Surfaces**: paper `#f3f5f6`, white cards, 4 to 6px corners. Panels over the sky
  are nearly opaque and have no blur.
- **Copy**: plain sentences. No labels above headings, no slogans, no section numbers.

## Motion

- Scroll position drives the flight. Each chapter holds its full shape while its
  copy is up, then hands over. Copy leaves before the shape breaks apart.
- Page changes fly the camera through the cloud deck in 1.7 seconds. The new page
  is usable immediately.
- Numbers are never tweened. A displayed value is always a recorded value.
- The masthead pause button and the device reduced-motion setting both stop the
  sky, transitions and drift. All content stays available.

## Data rules in the scene

- A missing fare is a dashed line and the words "No fare", never zero height.
- Columns start at zero. The ridge marks its 100 base with a dashed line.
- Missing MoSPI months stay as breaks in the spiral.
- A new shape or label must take its values from an API response.

## Layout

Landscape places the subject beside the copy. Screens narrower than 1.15:1 place it
above (`tall` in each pose). If that ratio changes, change it in both `World.ts` and
`aero.css`. Tool pages put an opaque sheet over the sky, so tables never compete with it.

## Verification

`npm run check:ui` covers sourced values, controls, pause, fallbacks, layouts and
automated WCAG rules. Inspect its screenshots in `.preview/ui/`, because text
contrast over the canvas is not machine-checked.
