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
