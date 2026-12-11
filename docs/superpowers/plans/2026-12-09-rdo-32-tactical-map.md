# RDO-32 Implementation Plan

Use one tactical controller per playable Valentine runtime. The resolved atlas and
the admitted tactical session supply geometry and player pins. Share camera and
selection state across the two views.

- [x] Add failing view tests for capture, focus, reduced motion and disposal.
- [x] Wire the overlay and its input capture into the runtime after game readiness.
- [x] Build terrain, roads, sectors and proxies from the existing sources. Cache
  the compact pass at 10 Hz and draw a reduced-resolution glow pass for briefing.
- [x] Verify state restoration, standalone/embedded screenshots, input gating and
  context recovery in the browser. Run the build, suites and governance checks.
