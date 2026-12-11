# Horse Race Visual and Action Implementation Plan

> Execute locally against the approved design; no delegation or commits are assumed.

**Goal:** Improve the existing Valentine arcade race as a playable, reviewable first iteration.

**Architecture:** Keep race simulation authoritative and the Three.js view an adapter. Improve camera, atmospheric presentation and transient race feedback without inventing source-map placements or changing money and multiplayer.

**Tech stack:** TypeScript, Three.js, Vite, Vitest.

**Spec:** `D:/Projects/RDO-RPG/data/reference/minigames/horse-race/visuals/grafik-und-actionplanung-2026-10-27.md`, approved by user 27.10.2026.

## Constraints and review focus

- Preserve existing course and source-model provenance; any visual dressing is authored gameplay without collision.
- Keep direction, AI, race rules, pause, reset and time trial functional.
- Respect reduced motion and release graphics resources on close.
- UI must keep the course visible and fit narrow screens and pointer controls.
- A screenshot or successful build is not full gameplay, route or visual acceptance.

## Tasks

1. `RaceView.ts`: improve sky and lighting, bring the follow camera closer while retaining sight of the route, and replace lingering dust with short-lived dust for all moving horses. Keep simulation independent of rendering.
2. `definition.ts`, `Race.css`: make rank, lap and action feedback clearer during racing and show meaningful place changes without altering race rules; keep status and controls accessible.
3. Browser-test start, input, arcade opponents, reset and narrow viewport; run `npx pnpm --filter @rdo-rpg/client test -- src/game/minigames/horse-race` and `npx pnpm -r build`. Record findings and remaining visual/gameplay acceptance limits in H4R-105.

Review: asset loading and disposal, missing graphics context, pause/focus handling, competing overlay elements, and operation with no rivals or no equipped action.
