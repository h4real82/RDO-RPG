# Valentine Kart SNES Direction – Implementation Plan

**Goal:** Reorient the horse-race prototype toward the user's Super Mario Kart SNES reference, with multiple bounded Valentine courses, player character on horseback, arcade controls, power-ups and dash pads.

**Architecture:** Preserve course definitions as authored gameplay separate from validated Valentine map provenance. Simulation owns boundary and boost effects; Three.js is a visual adapter. Retro presentation, course selection, character mounting and full item interactions require subsequent integrated work.

**References:** User direction of 27.10.2026; Nintendo Super Mario Kart manual, https://www.nintendo.com/es-es/games/oms/snes-classic/manuals/super-mario-kart/manual.pdf.

**First vertical increment:** On the existing arcade course, implement and verify bounded collisions, matching continuous authored hay-bale visuals and fixed dash pads. Time trial remains unchanged. This increment is not acceptance of multiple courses, retro visuals, game feel or original feature parity.

1. Add simulation tests for arcade barriers on both sides and boost activation; establish red before implementing.
2. Add arcade-only lateral boundary response and boost pad locations/effect; render both boundaries and pads from the same course data. Dispose all resources with the existing scene.
3. Verify tests, build, and real-input browser start, barrier and boost behavior. Record remaining gaps in H4R-105.
4. Follow-on work: multiple separately validated Valentine routes, SNES-style visual presentation and camera, current-character rendering, jump/drift and original-equivalent item set, eight racers and cup rules, and end-to-end gameplay and responsive acceptance.
