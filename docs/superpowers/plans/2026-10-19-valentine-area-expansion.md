# Valentine area expansion implementation plan

> **For agentic workers:** Use superpowers:executing-plans task-by-task; independent interior construction and read-only asset audit are delegated with separate file ownership.

**Goal:** Expand the existing playable Valentine with local source assets, readable roads/rails, textured interiors visible from outdoors, and balanced daylight colors.

**Architecture:** Keep the promoted source manifest authoritative for original imports. Explicit authored-gameplay geometry provides simplified doors/floors/interiors; source provenance remains unchanged. Interior presentation controls visibility only, never physical support. Extend existing pipeline and shared building registry rather than invent another world model.

**Tech stack:** TypeScript, Three.js, Vite, Python asset pipeline, existing Playwright.

**Spec:** User autonomous expansion request19.10.2026; AGENTS.md; docs/planning/Valentine-25D-Designentscheidung-2026-10-18.md and context-camera-interiors design.

## Constraints and review focus

- Preserve raw exports, mixed worktree changes, coordinate basis `[gameX,height,-gameY]`, confirmed boundary and decorative inaccessible forest; L22 excluded.
- No user confirmations/exports required for this work; missing data remains flagged. No invented original asset names or transformations.
- Original/own collision must not overlap. Hidden rendering retains collision/support. Floors and furnishings visible through openings outdoors; hide other rooms only in focused indoor view.
- Keep door/porch heights coherent. No terrain through indoor floors. Known interiors recognizable with textures; unknown/closed buildings at least a safe woodfloor.
- Track source changes, current coverage and remaining limits in H4R-27/28/47/93. Build alone does not mean map acceptance.

## Tasks

- [ ] Reproduce exterior visibility bug with failing InteriorPresentation test. Preserve floors/furniture outdoors while cutaway walls only appear in focused room; verify late-loaded originals and physics.
- [ ] Audit local drawable exports against source roots and active manifest. Promote only source-bound usable HD environmental/road/rail assets; add deterministic pipeline tests for additions, exclusion of LOD/helpers and reruns.
- [ ] Render overview and reference locations; diagnose rail/road surfaces before changing them. Use existing native textures and source paths, no flat arbitrary line overlay.
- [ ] Extend building details with authored safe floors/doors and reference-adapted fittings. Unit-test registry/context/collision; report built vs route-verified separately.
- [ ] Adjust daylight/material treatment conservatively after side-by-side screenshots; retain original textures and label shader approximations.
- [ ] Mandatory `npx pnpm -r build`, client/pipeline tests, desktop/mobile render and entrance/exit probes, representative core route. Independent review and fix important findings.
- [ ] Update planning/evidence in Main+Restart and Linear with exact scope, limits and next tasks; no full-city Done without full coverage.

Execution authorization: user explicitly requests autonomous implementation while absent, including independent design decisions; additional skill approval gates are superseded by that instruction. No commits/pushes in mixed checkout.

## Bounded closure at user request
19.10.2026: user requested closing the started task and returning to the normal plan. Source import/area support/material preview/exterior-interior visibility batch implemented and verified; full-city interiors and environment dressing are explicitly deferred. Current evidence and exact remaining scope: docs/planning/Valentine-Ausbau-Abschluss-2026-10-19.md. Full client suite195, generator4, workspacebuild, area overview, three saloonstairs, indoor/mobile/exit and bankentry/exit passed. No whole-map Done claim.
