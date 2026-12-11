# Valentine Issue Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement task-by-task. The user approved the full roadmap and implementation on 17.10.2026. Execute continuously; source gaps remain explicit.

**Goal:** Apply the approved Valentine cleanup, source asset integration, alignment and collision roadmap using existing original data and provide an actionable parallel user checklist.

**Architecture:** Assemble a separate reproducible verified scene from the preserved local preview plus the verified source recovery audit. Gameplay and inspector load that same manifest. Rendering, walkable surfaces, obstacle collision and camera occlusion get explicit source-derived roles. Preserve raw data and original generated input; no fabricated placement or blanket flips.

**Tech Stack:** Existing Python pipeline, TypeScript/Three.js, Vitest, pytest and repository Playwright scripts.

**Spec:** `D:/Projects/RDO-RPG/docs/Valentine-Map-Issue-Analyse-2026-10-17.md`, approved in this chat.

## Global Constraints

- Worktree: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`, branch `codex/rdo-restart-foundation`.
- Original game positions/quaternions, positive scales, right-handed `[x,z,-y]`; preserve physical heights. Resolve the stale skill convention against calibrated source evidence, do not mirror the scene.
- No invented layout, terrain, building, collider, or export filename. Only existing model/texture/placement data. Incomplete fields fail explicitly.
- Raw inputs read-only, binary assets ignored. No production deployment, database work, bulk uploads or shared-branch push.
- Listeners: null checks and defensive try/catch. Occlusion 0.15, depthWrite=false, recovery to original material state. Maximum roof overhang 0.5; source exceptions remain open unless safely repaired from evidence.
- Run targeted regression tests and `npx pnpm -r build`; visual and route acceptance require fresh screenshots and active collision.
- Stage/commit only reviewed task files if committing; no `git add .`. Keep user intake list in the main checkout accessible during work.

## Review Focus

1. Copied GLBs may reference external terrain textures: self-contained output or copied dependencies, no missing URL masked by successful load.
2. A recovery report can contain duplicate source copies, incompatible aliases, ORPHANHD and state variants: dedupe exact TRS, reject ambiguity and do not activate incompatible states.
3. A flat decal must not become a wall; a low walkable floor must not disable actual walls of the same building.
4. A higher floor on the other side of a wall must not enable climbing through it; missing terrain must not become a synthetic floor.
5. Async chunk loads, inspector picks and debug overlays must neither mutate shared materials nor silently diverge from gameplay.

### Task 1: Reproducible source scene and asset inventory (H4R-24/26/27)

**Files:** `tools/rdo_pipeline/src/rdo_pipeline/source_scene.py`, `cli.py`, matching `tests/test_source_scene.py`, `apps/client/src/game/world/SceneSource.ts`, `ValentineRuntime.ts`, `dev/MapInspector.ts`, `apps/client/vite.config.ts`.

**Interfaces:** Consumes existing `rdo_world_manifest.json`, world-state report, material-staged GLBs, source-audit `models[].worldPlacements`, and `_rotation_xyz`. Produces `verified-scene/rdo_world_manifest.json`, source audit/provenance and `scene-report.json`. Shared runtime base is `/runtime/valentine/verified-scene/`.

- [ ] Write tests: integrate a source root entity using exact TRS; exact duplicate source copies do not duplicate entities; ambiguous/missing source data do not place an object; retain layer-role separation; preserve the input manifest; missing external texture fails before promotion.
- [ ] Run `tools/rdo_pipeline/.venv/Scripts/python.exe -m pytest tools/rdo_pipeline/tests/test_source_scene.py -q`; expected RED then GREEN after implementation.
- [ ] Assemble from existing inputs into a separate directory; copy only approved referenced assets/dependencies and preserve input hashes. Inspector stops adding private recovery-only placements.
- [ ] Run client manifest/scene tests and source-scene runtime validation; expected identical IDs/TRS for gameplay and inspector with no missing staged files.

### Task 2: Provenance, terrain coverage and alignment (H4R-25/28)

**Files:** pipeline source-scene and coverage reporting; `apps/client/src/game/dev/MapInspector.ts`; map diagnostic tests; `docs/runbooks/valentine-issue-remediation.md`.

**Interfaces:** Consumes Task 1 manifest and original terrain sources; produces missing-terrain/source acquisition report and inspector selected asset/mesh/material/world coordinates.

- [ ] Add failing tests for available terrain recovery, no interpolation over absent source terrain, and stable source diagnostics.
- [ ] Enumerate local original terrain, convert/integrate only source-proven coverage. Reuse existing converter and documented tool references. Where source is absent, create exact missing candidate list and keep gap visible.
- [ ] Expose precise selection diagnostics and chosen viewport; screenshot coordinates are never invented world anchors.
- [ ] Run existing calibration at non-collinear points and positive determinants; expected no reflection and documented metrics. Update the coordinate convention only where the repository's proven basis is contradicted by stale guidance.

### Task 3: Walkable surfaces and collision roles (H4R-29)

**Files:** `apps/client/src/game/world/PlacementRoles.ts`, `TerrainGround.ts`, `VisibleMeshCollision.ts`, `player/PlayerController.ts`, `ValentineRuntime.ts`, matching tests.

**Interfaces:** Consumes Task 1 source-tagged placement; produces a role classifier, source-mesh ground sampling including valid floor surfaces, and collision-aware movement with bounded source-evidenced step handling. No broad box colliders or synthetic floors.

- [ ] Tests first: decal/helper does not block; building wall remains solid; sloped terrain and a low source floor are traversable, elevated floor behind a wall is not; gaps reject movement; diagonal movement can slide along a wall without tunneling.
- [ ] Reproduce RED, implement minimal separation of support and obstacles while preserving existing player input contract.
- [ ] Run targeted then full client tests; expected GREEN and no menu/input regression.

### Task 4: Material/layer diagnostics and browser acceptance (H4R-27/30/31/32)

**Files:** only material code demonstrated necessary by source inspection; browser verification script, issue-runbook, main user checklist.

**Interfaces:** Consumes Tasks 1–3 and existing reference poses; produces numerical/contact reports, screenshots, remaining source blockers and Linear acceptance updates.

- [ ] Reproduce decal/dach errors under no-occlusion camera; add regression tests for identified supported material mappings before code changes. Unsupported original shader semantics remain declared, not hidden.
- [ ] Verify ramp/tent/boardwalk contact and both route directions with active collision. Capture runtime and inspector at common views, desktop/mobile, errors, asset requests, determinant and contact state.
- [ ] Run `npx pnpm -r build`, pipeline/client/contract suites and relevant browser scripts. Expected: builds/tests pass; report route failures honestly if source remains absent.
- [ ] Fresh whole-change reviewer checks spec, tests, data promotion and remaining blockers. Fix important findings with RED→GREEN and full suite.
- [ ] Update Linear only for begun tasks; Done only where full issue acceptance is evidenced. Provide user checklist, results and remaining open gates.

## Pre-flight

Task 1 manifest IDs/roles feed Tasks 2–4: preserve existing contract, add optional tags rather than incompatible fields. Task 3 support queries feed movement and inspector collision: share classifier and source geometry, do not infer support from whole-model AABBs. Task 4 acceptance cannot be satisfied by partial source availability; missing terrain/unknown shaders are explicit blocked criteria, not invented fixes.

No automatic commit or push is required by this approved plan. Retain ledger and evidence while acceptance is open.

## Execution outcome, 17.10.2026

Task 1 is implemented and validated; H4R-24 inventory acceptance is Done. Tasks 2–4 have the local source scene, diagnostics, terrain-gap report, support/collision roles, material fixes and bounded browser checks implemented. Source gaps and broader acceptance remain open; the unchecked original acceptance items above must not be read as a claim of full map completion.

Final state:139placements (103building/detail,22road,14terrain); Client70/70,Pipeline139/139,Contracts11+2,validate-valentine and mandatorybuild pass. Freshbrowser:139sameIDs/positions,139positive determinants,source road0062/12↔20bothdirections pass with collisionon/noclipoff and noerrors; localL34/tentcontactprobes and desktop/mobileimages captured. Spatialcalibration139positive determinants pass.

One independent reviewer found three important defects, all reproduced with failing regression tests and corrected: ledge descent wall bypass, additiveHDemissive filtered as shell, and base-manifest optional activation bypass. No further review findings.

Remaining: six concrete source terrain exports, full original-material fidelity, asymmetric Media/collider registration, fullcorecircuit/ramp/door acceptance, allroof0.5measurement, allocclusionvisualacceptance and authoritative server parity. Details: docs/runbooks/valentine-issue-remediation.md. User checklist and outcome report are accessible in D:/Projects/RDO-RPG/docs/.

## Terrain continuation after user export delivery

The original six terrain exports arrived and have been integrated: exact original-name JOAAT/HD-entity matching, six isolated GLB exports with60complete source texture plans, original14terrainGLBs preserved byte-for-byte. Only safe negative-index identifiers and an optional terrain-preview input were added to pipeline code; no invented geometry or TRS. New scene145=103building/details+22roads+20terrain. New tests firstRED, thenGREEN; fullpipeline142pass. Fresh reviewer found nested-input dependency root issue; reproducedRED andfixedGREEN. Browser six new tiles render without errors,15previous source anchors hit actual ground,6localkeyboard segments passedbothdirections. Existing limitedroad0062/12↔20 also passesagain at145. Wholemap remainsopen, includingtwo additional bounds candidates fromexpanded125nonterrain-origin scope. User six-file task completed; no repeat export requested. Main outcome and ToDo docs updated. Mandatoryfinalbuild and sourcehash integrity gates retained.
