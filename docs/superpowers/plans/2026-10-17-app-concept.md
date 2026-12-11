# H4R-59 App Concept Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. User explicitly requests autonomous work without further confirmations; execute inline and obtain one fresh final review.

**Goal:** A clearly labelled DEV app concept joins a Western menu to the real existing solo scene, proves clean lifecycle/input boundaries and exposes a small set of effective settings.

**Architecture:** DOM AppShell over one existing renderer/runtime. SessionController owns loading/cancel/pause/leave and generations; bootstrap exposes readiness/abort and render pixel ratio. Existing default preview and inspector entrypoints remain usable. Multiplayer/media/minigame views honestly describe planned capabilities; no fake online states.

**Tech Stack:** existing TypeScript/Vite/Three.js, Vitest, Playwright. No new product dependencies.

**Spec:** docs/planning/App-{Screens,Architecture,Settings}-2026-10-17.md and user directive to continue during absence. Existing restart worktree reused, BASE ff200263 plus prior uncommitted remediation; no clean/reset/commit/push.

## Global Constraints

- DEV-only `?view=app-concept`; do not ship unfinished Stitch integration as the new production entry.
- Original geometry/transforms and shared boundary remain intact; all existing AGENTS.md guards apply.
- All new listeners defensive with null checks and try/catch. Unknown routes produce a closeable fallback.
- No live DB, media provider, Discord portal or uploads. Native Linear tracks actual work.
- Finish with `npx pnpm -r build`; do not build while a live Vite E2E is running (avoids HMR destroying test context).

## Review Focus

1. Canceled/failed/late loads never recreate HUD/global APIs or duplicate canvas after another start.
2. Holding movement while opening menu never resumes a stale key; typing and wheel under overlays do not control world/camera.
3. Load failure/blocked storage and repeated Leave/Retry remain usable, resources disposed exactly once.
4. Active settings have observable effect; unsupported options and multiplayer stay explicit planned states.
5. Desktop/mobile keyboard focus, Escape, scroll, and missing/unknown panels preserve an exit.

## Tasks

### 1. Lifecycle and settings contracts

- [x] Add failing tests for `AppSessionController` late-ready after cancel, duplicate start, failure/retry, menu capture and single dispose; `AppSettings` corrupt/missing/blocked storage and bounded supported values.
- [x] Run focused Vitest and observe expected failures, implement minimal modules under `apps/client/src/app/`, run green.

### 2. Existing runtime lifecycle adapter

- [x] Add failing bootstrap tests for readiness, cancellation/late disposal and failure callback; WorldChunkManager stops instantiating new placements after dispose; targeted input-gate test if helper needed.
- [x] Extend bootstrap optional runtime options/abort/readiness and pixel-ratio adapter, preserving default call sites.
- [x] Runtime checks abort before allocating/after chunk startup; on abort dispose source resources; no global state from canceled startup. Capture movement/zoom via optional app gate. Reject missing ground at initial spawn rather than pretend scene is ready.
- [x] Focused tests green and existing client suite.

### 3. DEV DOM shell

- [x] Add `AppShell.ts/.css` with menu, mode selection, real loading/solo, system menu, settings/manual/activity plans/project status, unknown route fallback.
- [x] Add DEV main entry, exactly one owned renderer/session and source-backed status. Scope CSS to concept root, retain semantic/native focus and reduced motion.
- [x] Working settings: UI scale, reduced DOM motion, DPR cap; versioned local store and reset. No dormant audio sliders claimed operational.

### 4. Evidence and closure

- [x] Browser: desktop/mobile menu, real scene ready, WASD moves, menu halts movement/wheel, Escape/focus, settings visibly apply/reload/reset, load cancel/retry/error, repeated start/leave with one canvas.
- [x] Existing preview/inspector smoke unaffected, tests and build in correct sequence.
- [x] One fresh reviewer, fix concrete defects and rerun only required checks. Update docs/Linear with proof and remaining production gates.

Ledger: `data/runtime/valentine/app-planning-2026-10-17/progress.md`. Plan only concerns this DEV implementation, not the entire unimplemented social roadmap.
