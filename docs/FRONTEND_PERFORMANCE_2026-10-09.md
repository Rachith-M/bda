# Frontend rendering review: 9 October 2026

Production preview, deterministic disposable fixture, installed Chrome in native headless mode.
Backend: ANGLE / Intel Iris Xe Graphics / Direct3D11. Desktop DPR 1.5; narrow stage DPR capped at 1.25.
Ten-second windows follow warm-up. The harness observes actual completed render-counter mutations, including browser scheduling.
These are draw submissions per second, not GPU timer-query timings, physical-phone FPS or hosted Core Web Vitals.

| Scene | CSS viewport width | Draws/s | Median interval | P95 interval | P99 interval | Gaps >34 ms | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| overview | 1440 | 56.4 | 18.0 ms | 20.8 ms | 22.2 ms | 0 | 0 |
| globe | 1440 | 56.3 | 18.2 ms | 21.3 ms | 22.5 ms | 0 | 0 |
| routes | 1440 | 56.4 | 17.8 ms | 21.0 ms | 22.2 ms | 0 | 0 |
| history | 1440 | 56.3 | 17.8 ms | 18.8 ms | 19.3 ms | 0 | 0 |
| quality | 1440 | 56.2 | 17.8 ms | 18.7 ms | 19.1 ms | 0 | 0 |
| method | 1440 | 51.3 | 21.0 ms | 35.2 ms | 37.9 ms | 41 | 0 |
| overview | 390 | 56.4 | 17.8 ms | 19.1 ms | 20.0 ms | 0 | 0 |
| globe | 390 | 56.3 | 17.8 ms | 18.9 ms | 19.6 ms | 0 | 0 |

Desktop uses HDR diffusion; narrow layouts use direct rendering. The narrow cases run on the same laptop GPU, not a phone.
Routes are explicitly measured in the India perspective; the globe has separate windows.
Methodology has less headroom than the other scenes in this environment. Its fit now reuses a safe camera distance and still checks complete bounds; support studies share projected vertices and one rotation basis without reducing tessellation.
Separate methodology runs varied around 51-53 draws/s. No measured FPS improvement is claimed for those code optimizations.
All sampled windows have zero JavaScript long tasks. The methodology still has some intervals above 34 ms, so this review does not certify a universal 60 FPS target.

Validation: all 16 frontend scripts passed, including WCAG/keyboard/state checks, GPU pause/resource lifecycle, geometry, opening film, globe, archive, atmospheric gradients and cadence measurement.
After the final optimizations, archive, spatial and visual suites passed again. Seven backend foundation tests passed against isolated fixtures.
Atmospheric gradient and route-lighting checks also passed with explicitly forced SwiftShader.

Three.js and ECharts remain lazy; build advisories remain for the roughly 722 kB GPU and 519 kB chart chunks (195.5/176.5 kB gzip). Main JavaScript is about 339 kB/105.6 kB gzip; CSS about 129 kB/24.2 kB gzip.
Physical-device validation, manual screen-reader conformance and hosted Core Web Vitals remain outside what this local headless environment can establish.
Sound remains deferred. Raw screenshots and measurement JSON are intentionally ignored under .preview/.

## Crafted instrument environment

The final instrument pass was measured against a Vite production build served
on 5174 with the disposable API on 8001. Native headless Chromium used Intel Iris
Xe / ANGLE D3D11. Each of eight scenes was sampled for ten seconds after warm-up
at 1440 and 390 CSS pixels, with a 1.5 device-scale factor. Observed submissions
were 60.04-60.13 renders/second; all sixteen windows had zero intervals above
34ms and zero JavaScript long tasks. P95 intervals were approximately 17.6-20.3ms.
The network/portrait use 61/63 draws on desktop; methodology uses 25 on its
existing direct-rendering path. Other desktop scenes retain HDR diffusion.

These measurements include browser scheduling, not GPU timer-query durations.
The narrow cases use this laptop GPU, not a physical phone. This is no universal
60 FPS or hosted Web Vitals guarantee, and the earlier samples are not a
controlled before/after comparison. Raw measurements are in the ignored
`.preview/final-review/instruments-performance.json`.

Production TypeScript/build, all seventeen functional/GPU suites and the expanded
cadence harness pass. Checks cover real housing pixels and GPU disposal, linked
route preview without requests, exact fares/indices, SVG trace/pause, geography,
lighting stability, persistent context, startup, WCAG, keyboard, offline/error
states, reduced motion and responsive composition. A narrow paused portrait
return timed out once and passed its isolated rerun; diagnostics are retained.
All browser/GPU scripts now default to the disposable 5174/8001 fixture rather
than the normal research service. No observations or collector behavior changed.

Final main entry is 340.93kB / 106.43kB gzip, CSS 132.83kB / 24.92kB gzip,
lazy graphics 739.04kB / 200.99kB gzip, and shared lazy chart code 520.55kB /
176.99kB gzip. Existing large-chunk advisories remain. The instrument pass adds
no dependencies, external assets, extra WebGL contexts or shadow-map passes.
Sound, physical-device validation, manual screen-reader verification and hosted
Core Web Vitals remain deferred/unmeasured.

## Physical observatory extension

The subsequent Oryzo-inspired pass adds portrait/archive approaches and machined
instruments. The first full eight-scene desktop/narrow production run passed:
India, portrait, globe, routes, history, archive approach and coverage measured
56.0-56.2 draws/s on desktop; every narrow scene measured 55.8-56.1 draws/s.
The heavier desktop method initially measured 41.9 draws/s, with 50 draw calls.
Batching its stationary housings and instancing sections reduced calls to 22,
but a separate run remained around 40 draws/s: no cadence gain is attributed to
batching alone. A supporting-art diagnostic also exposed contention from Canvas
polygon-edge rasterization. Ribbons retain their full tessellation but now fill
their surfaces without stroking every internal face, and mostly clipped studies
suspend animation until at least 35% visible.

The final method composition uses crisp direct material lighting instead of the
full-resolution HDR diffusion pass. Other desktop scenes keep HDR diffusion.
The final targeted production run recorded:

| Scene | Width | Draws/s | Median interval | P95 | P99 | Gaps >34 ms | Long tasks | Calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| method, direct | 1440 | 60.08 | 16.9 ms | 20.5 ms | 21.7 ms | 0 | 0 | 19 |
| method, direct | 390 | 60.07 | 16.7 ms | 17.5 ms | 17.9 ms | 0 | 0 | 19 |

These are sequential samples on this laptop, not a controlled thermal study or
a universal 60 FPS guarantee. Build and all sixteen functional/GPU checks passed;
portrait, archive, spatial and observatory checks passed after batching, with
visual/archive/observatory rerun for the final lighting path. Seven isolated
foundation tests passed. The expanded cadence harness also passed; it records
measurements rather than certifying a cross-device frame-rate budget.
GPU chunk is approximately 734 kB/199.4 kB gzip, main entry 341 kB/106.4 kB gzip,
CSS 131 kB/24.5 kB gzip; ECharts remains 519 kB/176.5 kB gzip. Lazy chunk size
advisories, physical-device, screen-reader and hosted Web Vitals limits remain.
