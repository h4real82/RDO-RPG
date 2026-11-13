# H4R-107 worktree inventory

Snapshot: 2026-11-13; checkout `D:\Projects\RDO-RPG`; branch `codex/valentine-livefeedback-access`; HEAD `0c4eb087ed4e1d7cf6dbd7f55b758cef128230f7`.

## Provenance and destination

- Observed source: this mixed worktree. Git status contains tracked modifications and untracked files; Git does not encode their individual author or intended destination. Per-path origin therefore remains **unverified** and must not be inferred from filenames.
- Comparison anchor: `codex/rdo-restart-foundation` at `2c41485b151c4d37c18e09c6da3135070cc78327`, which is an ancestor of the current HEAD (merge-base matches that commit).
- Candidate destination: current `codex/valentine-livefeedback-access` branch, pending ownership/provenance review for each group. No files were moved, deleted, or overwritten.
- Scope boundary: no wholesale staging/commit. Only this inventory is isolated for the H4R-107 checkpoint.

## Status counts by top-level path

| Path | Entries |
| --- | ---: |
| `.agent` | 4 |
| `.agents` | 4 |
| `.archify` | 26 |
| `.github` | 5 |
| `.stitch` | 14 |
| `.superpowers` | 27 |
| `"data` | 43 |
| `(root)` | 13 |
| `apps` | 333 |
| `data` | 114 |
| `docs` | 80 |
| `packages` | 7 |
| `scratch` | 177 |
| `scripts` | 167 |
| `supabase` | 1 |
| `tools` | 42 |

Total status entries: **1057** (including untracked files and directory contents via -uall).

## Functional grouping of tracked client changes (2026-11-13 refresh)

Current `git diff --name-only -- apps/client/src` groups the tracked client changes into these areas. Counts include source and test files and are a navigation aid, not provenance evidence:

| Functional area | Changed paths |
| --- | ---: |
| App shell and account views | 6 |
| Building registry and shared types | 4 |
| Economy and account storage | 3 |
| HUD and presentation | 2 |
| Input gestures | 2 |
| Interiors, access, furniture and collision | 21 |
| Minigames and race simulation | 19 |
| NPCs | 2 |
| Other client files | 4 |
| Other game runtime systems | 22 |
| Player camera and movement | 8 |
| Venues | 16 |

This grouping is checkout-local. It does not establish author, source branch or intended destination for any path. Those remain open decisions for each functional group. `git diff --check` reports trailing blank lines at EOF in 11 already-dirty files across client, docs and scripts; no whitespace cleanup was applied because it would alter unrelated mixed-worktree files.

## Current verification boundary

This refresh only adds the grouping above. The latest repository-wide build and client/world-contract test results are recorded in the Linear comment from 2026-11-13 05:01 UTC. No new implementation, source movement, or test expectation change is included here.

## Selective integration decisions · 2026-11-13

Current working-tree refresh after the inventory snapshot: branch `codex/valentine-livefeedback-access`, HEAD `27db436d`; 222 tracked modified paths and 823 untracked paths remain. The initial inventory snapshot is preserved above as a point-in-time record.

| Group | Decision | Evidence |
| --- | --- | --- |
| Account and character directory | Keep in the active checkout. The account controller and character view are used by the current app; the model roster and its catalog are direct view dependencies. | Local commit `673ca686`; pre-commit file backup at `D:/Projects/RDO-RPG-Backups/2026-11-13-h4r107-account-model-catalog`. Full client suite 758/758 and workspace build pass. |
| Shared input bindings, interaction and HUD | Keep in the active checkout. The shared key definitions supply the same interaction and menu bindings to the runtime and player-facing control guide. | Local commit `27db436d`; pre-commit backup at `D:/Projects/RDO-RPG-Backups/2026-11-13-h4r107-input-controls-group`. Targeted tests 10/10, full client suite 758/758 and workspace build pass. |

These decisions select the current active checkout as the destination; they do not establish who authored the prior worktree contents or where those contents originated. All other groups remain pending review. No wholesale commit, deletion, or asset relocation was performed. The modified AppShell still depends on additional unversioned modules and remains outside these commits.

## Complete path list

`M`/`D`/`A` are the worktree status columns; `??` means untracked. Status is evidence of presence only, not provenance.

| Status | Path |
| --- | --- |
| `M` | `AGENTS.md` |
| `M` | `README.md` |
| `M` | `Start-Valentine-Karte-2026-10-24.cmd` |
| `M` | `apps/client/index.html` |
| `M` | `apps/client/src/app/AccountController.ts` |
| `M` | `apps/client/src/app/AccountViews.css` |
| `M` | `apps/client/src/app/AccountViews.test.ts` |
| `M` | `apps/client/src/app/AccountViews.ts` |
| `M` | `apps/client/src/app/AppShell.css` |
| `M` | `apps/client/src/app/AppShell.ts` |
| `M` | `apps/client/src/game/ValentineRuntime.test.ts` |
| `M` | `apps/client/src/game/ValentineRuntime.ts` |
| `M` | `apps/client/src/game/buildings/BuildingRegistry.test.ts` |
| `M` | `apps/client/src/game/buildings/BuildingRegistry.ts` |
| `M` | `apps/client/src/game/buildings/BuildingTypes.ts` |
| `M` | `apps/client/src/game/buildings/RoomTransform.ts` |
| `M` | `apps/client/src/game/dev/MapInspector.css` |
| `M` | `apps/client/src/game/dev/MapInspector.ts` |
| `M` | `apps/client/src/game/economy/Economy.test.ts` |
| `M` | `apps/client/src/game/economy/LocalAccountStore.ts` |
| `M` | `apps/client/src/game/economy/WalletService.ts` |
| `M` | `apps/client/src/game/input/CanvasPointerGestures.test.ts` |
| `M` | `apps/client/src/game/input/CanvasPointerGestures.ts` |
| `M` | `apps/client/src/game/interaction/FallbackMenu.ts` |
| `M` | `apps/client/src/game/interaction/InteractionRuntime.ts` |
| `M` | `apps/client/src/game/interiors/AuthoredRoom.test.ts` |
| `M` | `apps/client/src/game/interiors/CollisionOwnership.ts` |
| `M` | `apps/client/src/game/interiors/DartboardCabinet.ts` |
| `M` | `apps/client/src/game/interiors/EntrancePicking.test.ts` |
| `M` | `apps/client/src/game/interiors/EntrancePicking.ts` |
| `M` | `apps/client/src/game/interiors/ExitRoute.test.ts` |
| `M` | `apps/client/src/game/interiors/ExitRoute.ts` |
| `M` | `apps/client/src/game/interiors/FurnitureBatch.ts` |
| `M` | `apps/client/src/game/interiors/InteriorActors.test.ts` |
| `M` | `apps/client/src/game/interiors/InteriorActors.ts` |
| `M` | `apps/client/src/game/interiors/InteriorFurniture.test.ts` |
| `M` | `apps/client/src/game/interiors/InteriorPresentation.test.ts` |
| `M` | `apps/client/src/game/interiors/InteriorPresentation.ts` |
| `M` | `apps/client/src/game/interiors/InteriorWalls.ts` |
| `M` | `apps/client/src/game/interiors/ProximityHints.test.ts` |
| `M` | `apps/client/src/game/interiors/ProximityHints.ts` |
| `M` | `apps/client/src/game/interiors/ReferenceFurniture.test.ts` |
| `M` | `apps/client/src/game/interiors/ReferenceFurniture.ts` |
| `M` | `apps/client/src/game/interiors/RoomAppearance.test.ts` |
| `M` | `apps/client/src/game/interiors/RoomAppearance.ts` |
| `M` | `apps/client/src/game/interiors/SaloonFurniture.ts` |
| `M` | `apps/client/src/game/minigames/MinigameHost.test.ts` |
| `M` | `apps/client/src/game/minigames/MinigameHost.ts` |
| `M` | `apps/client/src/game/minigames/MinigameRegistry.test.ts` |
| `M` | `apps/client/src/game/minigames/MinigameRegistry.ts` |
| `M` | `apps/client/src/game/minigames/archery/definition.ts` |
| `M` | `apps/client/src/game/minigames/blackjack/definition.ts` |
| `M` | `apps/client/src/game/minigames/boxing/definition.ts` |
| `M` | `apps/client/src/game/minigames/color-cards/definition.ts` |
| `M` | `apps/client/src/game/minigames/darts/definition.ts` |
| `M` | `apps/client/src/game/minigames/horse-race/Race.css` |
| `M` | `apps/client/src/game/minigames/horse-race/RaceSimulation.test.ts` |
| `M` | `apps/client/src/game/minigames/horse-race/RaceSimulation.ts` |
| `M` | `apps/client/src/game/minigames/horse-race/RaceView.ts` |
| `M` | `apps/client/src/game/minigames/horse-race/definition.ts` |
| `M` | `apps/client/src/game/minigames/mini-golf/definition.ts` |
| `M` | `apps/client/src/game/minigames/poker/PokerRules.ts` |
| `M` | `apps/client/src/game/minigames/poker/definition.ts` |
| `M` | `apps/client/src/game/minigames/wettsaufen/Wettsaufen.test.ts` |
| `M` | `apps/client/src/game/minigames/wettsaufen/definition.ts` |
| `M` | `apps/client/src/game/npcs/TownNpcs.test.ts` |
| `M` | `apps/client/src/game/npcs/TownNpcs.ts` |
| `M` | `apps/client/src/game/player/ContextCamera.test.ts` |
| `M` | `apps/client/src/game/player/ContextCamera.ts` |
| `M` | `apps/client/src/game/player/OcclusionController.test.ts` |
| `M` | `apps/client/src/game/player/OcclusionController.ts` |
| `M` | `apps/client/src/game/player/OrthographicFollowCamera.test.ts` |
| `M` | `apps/client/src/game/player/OrthographicFollowCamera.ts` |
| `M` | `apps/client/src/game/player/PlayerController.test.ts` |
| `M` | `apps/client/src/game/player/PlayerController.ts` |
| `M` | `apps/client/src/game/presentation/Hud.test.ts` |
| `M` | `apps/client/src/game/presentation/Hud.ts` |
| `M` | `apps/client/src/game/venues/ArtworkViewer.ts` |
| `M` | `apps/client/src/game/venues/BankDesk.ts` |
| `M` | `apps/client/src/game/venues/CemeteryModal.test.ts` |
| `M` | `apps/client/src/game/venues/CemeteryModal.ts` |
| `M` | `apps/client/src/game/venues/CinemaPlayer.ts` |
| `M` | `apps/client/src/game/venues/HotelGuestDialog.ts` |
| `M` | `apps/client/src/game/venues/MemorialRoom.ts` |
| `M` | `apps/client/src/game/venues/MusicPlayer.css` |
| `M` | `apps/client/src/game/venues/MusicPlayer.ts` |
| `M` | `apps/client/src/game/venues/SaloonBar.test.ts` |
| `M` | `apps/client/src/game/venues/SaloonBar.ts` |
| `M` | `apps/client/src/game/venues/ScreenEffects.ts` |
| `M` | `apps/client/src/game/venues/VenueActivities.test.ts` |
| `M` | `apps/client/src/game/venues/VenueActivities.ts` |
| `M` | `apps/client/src/game/venues/VenueDialog.ts` |
| `M` | `apps/client/src/game/venues/Venues.css` |
| `M` | `apps/client/src/game/world/AuthoredBank.test.ts` |
| `M` | `apps/client/src/game/world/AuthoredBank.ts` |
| `M` | `apps/client/src/game/world/AuthoredDecorations.test.ts` |
| `M` | `apps/client/src/game/world/AuthoredSaloon.test.ts` |
| `M` | `apps/client/src/game/world/AuthoredSurfaceRepair.test.ts` |
| `M` | `apps/client/src/game/world/AuthoredSurfaceRepair.ts` |
| `M` | `apps/client/src/game/world/DrawableMaterialPreview.test.ts` |
| `M` | `apps/client/src/game/world/DrawableMaterialPreview.ts` |
| `M` | `apps/client/src/game/world/ModelAssetCache.test.ts` |
| `M` | `apps/client/src/game/world/ModelAssetCache.ts` |
| `M` | `apps/client/src/game/world/SourceAppearance.ts` |
| `M` | `apps/client/src/game/world/SourceTraversal.ts` |
| `M` | `apps/client/src/game/world/TerrainGround.test.ts` |
| `M` | `apps/client/src/game/world/TerrainGround.ts` |
| `M` | `apps/client/src/game/world/VisibleMeshCollision.test.ts` |
| `M` | `apps/client/src/game/world/VisibleMeshCollision.ts` |
| `M` | `apps/client/src/main.ts` |
| `M` | `apps/client/src/map-preview.ts` |
| `M` | `apps/client/src/menu.ts` |
| `M` | `apps/client/src/world/ThreeWorld.ts` |
| `M` | `apps/server/src/index.ts` |
| `M` | `apps/server/src/rooms/SourceBoundaryRoom.ts` |
| `M` | `apps/server/src/rooms/WorldRoom.ts` |
| `M` | `data/reference/minigames/archery/game.json` |
| `M` | `data/reference/minigames/archery/variants/target-practice.json` |
| `M` | `data/reference/minigames/blackjack/game.json` |
| `M` | `data/reference/minigames/blackjack/variants/valentine-blackjack-table.json` |
| `M` | `data/reference/minigames/boxing/game.json` |
| `M` | `data/reference/minigames/boxing/variants/saloon-brawl.json` |
| `M` | `data/reference/minigames/color-cards/game.json` |
| `M` | `data/reference/minigames/color-cards/variants/western-uno.json` |
| `M` | `data/reference/minigames/darts/game.json` |
| `M` | `data/reference/minigames/horse-race/variants/circuit-sprint.json` |
| `M` | `data/reference/minigames/maexchen/game.json` |
| `M` | `data/reference/minigames/mini-golf/game.json` |
| `M` | `data/reference/minigames/poker/game.json` |
| `M` | `data/reference/minigames/poker/variants/valentine-holdem-practice.json` |
| `M` | `data/reference/minigames/registry.json` |
| `M` | `data/reference/minigames/skat/game.json` |
| `M` | `data/reference/valentine/buildings/bank/building.json` |
| `M` | `data/reference/valentine/buildings/bank/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/church/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/doctor/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/entrance-repair.json` |
| `M` | `data/reference/valentine/buildings/general-store/building.json` |
| `M` | `data/reference/valentine/buildings/general-store/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/gunsmith/building.json` |
| `M` | `data/reference/valentine/buildings/gunsmith/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/hotel/building.json` |
| `M` | `data/reference/valentine/buildings/hotel/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/hotel/floors/upper.json` |
| `M` | `data/reference/valentine/buildings/hotel/visuals/README.md` |
| `M` | `data/reference/valentine/buildings/law-office/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/registry.json` |
| `M` | `data/reference/valentine/buildings/second-saloon/building.json` |
| `M` | `data/reference/valentine/buildings/second-saloon/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/sheriff-house/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/shipping-stand/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/smithfields-saloon/building.json` |
| `M` | `data/reference/valentine/buildings/smithfields-saloon/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/smithy/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/station/building.json` |
| `M` | `data/reference/valentine/buildings/station/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucbarns-barn2/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucbarns-barn2/floors/upper.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucbarns-barn3/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucbarns-barn3/floors/upper.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucyard-barn/building.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucyard-barn/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucyard-chkcoop/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucyard-shed/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucyard-stable2/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucyard-stable2/floors/upper.json` |
| `M` | `data/reference/valentine/buildings/val-01-aucyard-stables/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-03-jail-ext/building.json` |
| `M` | `data/reference/valentine/buildings/val-03-jail-ext/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-03-stable-ext/building.json` |
| `M` | `data/reference/valentine/buildings/val-03-stable-ext/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-05-pigpen-a/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-05-res-a/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-05-res-c/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-05-res-d/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-05-res-e/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-06-auchouseb-ext/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-06-auchouseb-ext/floors/upper.json` |
| `M` | `data/reference/valentine/buildings/val-07-magic-ticketbooth/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-07-magiclantern-ext/building.json` |
| `M` | `data/reference/valentine/buildings/val-07-magiclantern-ext/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-07-resf-ext/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-auchouse-ext/floors/ground.json` |
| `M` | `data/reference/valentine/buildings/val-freightstn/floors/ground.json` |
| `M` | `data/reference/valentine/environment-dressing.json` |
| `M` | `data/reference/valentine/map-completion.json` |
| `M` | `data/reference/valentine/material-substitutions.json` |
| `M` | `data/reference/valentine/north-environment.json` |
| `M` | `data/runtime/valentine/pois.json` |
| `M` | `docs/planning/Codex-Headless-Map-2026-10-23.md` |
| `M` | `docs/planning/Valentine-Gesamtfertigstellung-2026-10-24.md` |
| `M` | `docs/runbooks/valentine-map-start.md` |
| `M` | `docs/specifications/custom-artwork-spec.md` |
| `M` | `package.json` |
| `M` | `packages/shared/package.json` |
| `M` | `packages/shared/src/constants.ts` |
| `M` | `packages/shared/src/index.ts` |
| `M` | `packages/shared/src/schema.ts` |
| `M` | `packages/shared/src/types.ts` |
| `M` | `packages/world-contracts/schema/world-manifest.schema.json` |
| `M` | `scripts/authored-foliage.mjs` |
| `M` | `scripts/authored-landscape.test.mjs` |
| `M` | `scripts/authored-world-decorations.mjs` |
| `M` | `scripts/authored-world-decorations.test.mjs` |
| `M` | `scripts/e2e-check.mjs` |
| `M` | `scripts/e2e-connected-floors.mjs` |
| `M` | `scripts/e2e-map-grand-tour.mjs` |
| `M` | `scripts/e2e-map-survey.mjs` |
| `M` | `scripts/e2e-packaged-map.mjs` |
| `M` | `scripts/e2e-player-accounts.mjs` |
| `M` | `scripts/e2e-route-check.mjs` |
| `M` | `scripts/e2e-whole-map.mjs` |
| `M` | `scripts/ingest-tripo-assets.mjs` |
| `M` | `scripts/inspect-hotel-parts.mjs` |
| `M` | `scripts/package-valentine-map.mjs` |
| `M` | `scripts/prepare-authored-dressing.mjs` |
| `M` | `scripts/prepare-livery-camp.mjs` |
| `M` | `scripts/prepare-map-completion.mjs` |
| `M` | `scripts/serve-valentine-map.mjs` |
| `M` | `tools/convert_models_blender.py` |
| `M` | `tools/rdo_pipeline/src/rdo_pipeline/cli.py` |
| `M` | `tools/rdo_pipeline/src/rdo_pipeline/drawable_materials.py` |
| `M` | `tools/rdo_pipeline/src/rdo_pipeline/inventory.py` |
| `M` | `tools/rdo_pipeline/src/rdo_pipeline/placement_recovery.py` |
| `M` | `tools/rdo_pipeline/src/rdo_pipeline/terrain_coverage.py` |
| `M` | `tools/rdo_pipeline/src/rdo_pipeline/world_state.py` |
| `M` | `tools/rdo_pipeline/tests/test_drawable_materials.py` |
| `M` | `tools/rdo_pipeline/tests/test_inventory.py` |
| `M` | `tools/rdo_pipeline/tests/test_placement_recovery.py` |
| `M` | `tools/rdo_pipeline/tests/test_terrain_coverage.py` |
| `??` | `.agent/skills/gameplay-mechanics-economy-loop/SKILL.md` |
| `??` | `.agent/skills/spatial-collision-bvh-traversal/SKILL.md` |
| `??` | `.agent/skills/threejs-25d-tilemap-rendering/SKILL.md` |
| `??` | `.agent/skills/webgl-performance-memory-optimization/SKILL.md` |
| `??` | `.agents/skills/gameplay-mechanics-economy-loop/SKILL.md` |
| `??` | `.agents/skills/spatial-collision-bvh-traversal/SKILL.md` |
| `??` | `.agents/skills/threejs-25d-tilemap-rendering/SKILL.md` |
| `??` | `.agents/skills/webgl-performance-memory-optimization/SKILL.md` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.browser-check.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.delivery.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.finalize-summary.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.finalize.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.html` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.browser-check.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.delivery.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.finalize-summary.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.finalize.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.html` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/candidate.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.browser-check.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.delivery.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.finalize-summary.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.finalize.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.html` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.1440x900.dark.png` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.1440x900.light.png` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.2048x1320.dark.png` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.2048x1320.light.png` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.html` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.json` |
| `??` | `.archify/architecture-valentine-renderstatus-20261017-031127/build-diagram.py` |
| `??` | `.archify/architecture-valentine-renderstatus-20261017-031127/linear-status.json` |
| `??` | `.github/copilot-instructions.md` |
| `??` | `.github/skills/gameplay-mechanics-economy-loop.md` |
| `??` | `.github/skills/spatial-collision-bvh-traversal.md` |
| `??` | `.github/skills/threejs-25d-tilemap-rendering.md` |
| `??` | `.github/skills/webgl-performance-memory-optimization.md` |
| `??` | `.stitch/designs/menu-review-361503569235164707.html` |
| `??` | `.stitch/designs/menu-review-361503569235164707.png` |
| `??` | `.stitch/designs/player-account.html` |
| `??` | `.stitch/designs/player-account.png` |
| `??` | `.stitch/designs/recovered/about-content.html` |
| `??` | `.stitch/designs/recovered/about.html` |
| `??` | `.stitch/designs/recovered/character.html` |
| `??` | `.stitch/designs/recovered/login.html` |
| `??` | `.stitch/designs/recovered/play.html` |
| `??` | `.stitch/designs/recovered/register.html` |
| `??` | `.stitch/designs/recovered/settings-content.html` |
| `??` | `.stitch/designs/recovered/settings.html` |
| `??` | `.stitch/designs/recovered/status-content.html` |
| `??` | `.stitch/designs/recovered/status.html` |
| `??` | `.superpowers/bank-measure.mjs` |
| `??` | `.superpowers/brainstorm/.gitignore` |
| `??` | `.superpowers/darts-20261028.err` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/approach-saloon.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/approach-saloon.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/idle.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/idle.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/report.json` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/approach-saloon.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/approach-saloon.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/idle.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/idle.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/report.json` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/approach-saloon.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/approach-saloon.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/idle.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/idle.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/report.json` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/profile.mjs` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/approach-saloon.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/approach-saloon.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/idle.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/idle.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/report.json` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/stitch-source-current.html` |
| `??` | `.superpowers/gemini-minigames.err` |
| `??` | `.superpowers/race-preview-20261027.err` |
| `??` | `.tripo_key` |
| `??` | `Start-Valentine-Karte.cmd` |
| `??` | `apps/client/drink-thumb.html` |
| `??` | `apps/client/e2e-scene.png` |
| `??` | `apps/client/minigame-grafikbestand-20261027.html` |
| `??` | `apps/client/public/assets/ammo/ammo_arrows.png` |
| `??` | `apps/client/public/assets/ammo/ammo_pistol.png` |
| `??` | `apps/client/public/assets/ammo/ammo_repeater.png` |
| `??` | `apps/client/public/assets/ammo/ammo_revolver.png` |
| `??` | `apps/client/public/assets/ammo/ammo_shotgun.png` |
| `??` | `apps/client/public/assets/ammo/ammo_sniper.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a_var1.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a_var2.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a_var3.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b_var1.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b_var2.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b_var3.png` |
| `??` | `apps/client/public/assets/consumables/dynamite.png` |
| `??` | `apps/client/public/assets/drinks/bartender_safety_gear.png` |
| `??` | `apps/client/public/assets/drinks/bottle_absinth.png` |
| `??` | `apps/client/public/assets/drinks/bottle_heineken.png` |
| `??` | `apps/client/public/assets/drinks/bottle_jack_daniels.png` |
| `??` | `apps/client/public/assets/drinks/bottle_jaegermeister.png` |
| `??` | `apps/client/public/assets/drinks/bottle_jim_beam.png` |
| `??` | `apps/client/public/assets/drinks/bottle_luebzer.png` |
| `??` | `apps/client/public/assets/drinks/bottle_mezcal.png` |
| `??` | `apps/client/public/assets/drinks/bottle_paulaner.png` |
| `??` | `apps/client/public/assets/drinks/bottle_schnaps.png` |
| `??` | `apps/client/public/assets/drinks/bottle_wikueler.png` |
| `??` | `apps/client/public/assets/drinks/canister_bleach.png` |
| `??` | `apps/client/public/assets/drinks/glass_absinth_flame.png` |
| `??` | `apps/client/public/assets/drinks/glass_shot_kurze.png` |
| `??` | `apps/client/public/assets/drinks/glass_whiskey_tumbler.png` |
| `??` | `apps/client/public/assets/vehicles/mazda_323_faded_red.glb` |
| `??` | `apps/client/public/assets/vehicles/mazda_323_faded_red.png` |
| `??` | `apps/client/public/assets/weapons/carcano_rifle.png` |
| `??` | `apps/client/public/assets/weapons/cattleman_revolver.png` |
| `??` | `apps/client/public/assets/weapons/cattleman_revolver_var1.png` |
| `??` | `apps/client/public/assets/weapons/cattleman_revolver_var2.png` |
| `??` | `apps/client/public/assets/weapons/cattleman_revolver_var3.png` |
| `??` | `apps/client/public/assets/weapons/hunting_bow.png` |
| `??` | `apps/client/public/assets/weapons/navy_revolver.png` |
| `??` | `apps/client/public/assets/weapons/navy_revolver_var1.png` |
| `??` | `apps/client/public/assets/weapons/navy_revolver_var2.png` |
| `??` | `apps/client/public/assets/weapons/navy_revolver_var3.png` |
| `??` | `apps/client/public/assets/weapons/repeater_rifle.png` |
| `??` | `apps/client/public/assets/weapons/semi_auto_pistol.png` |
| `??` | `apps/client/public/assets/weapons/semi_auto_pistol_var1.png` |
| `??` | `apps/client/public/assets/weapons/semi_auto_pistol_var2.png` |
| `??` | `apps/client/public/assets/weapons/semi_auto_pistol_var3.png` |
| `??` | `apps/client/public/assets/weapons/shotgun.png` |
| `??` | `apps/client/public/assets/weapons/sniper_rifle.png` |
| `??` | `apps/client/public/frontier/outlaw-portrait.png` |
| `??` | `apps/client/public/frontier/provenance.json` |
| `??` | `apps/client/public/frontier/saloon-backdrop.jpg` |
| `??` | `apps/client/public/minigames/gemini/archery.html` |
| `??` | `apps/client/public/minigames/gemini/blackjack.html` |
| `??` | `apps/client/public/minigames/gemini/boxing.html` |
| `??` | `apps/client/public/minigames/gemini/duel.html` |
| `??` | `apps/client/public/minigames/gemini/golf.html` |
| `??` | `apps/client/public/minigames/gemini/kart.html` |
| `??` | `apps/client/public/minigames/gemini/terrain-support.json` |
| `??` | `apps/client/public/minigames/gemini/uno.html` |
| `??` | `apps/client/public/minigames/gemini/valentine-map-bridge.js` |
| `??` | `apps/client/public/minigames/gemini/vendor/dependencies.json` |
| `??` | `apps/client/public/minigames/gemini/vendor/fontawesome-6.4.0.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-archery.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-blackjack.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-boxing.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-duel.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-golf.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-kart.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-uno.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/tailwind-uno.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/tailwind.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/three-r128.min.js` |
| `??` | `apps/client/src/app/MinigameGuide.css` |
| `??` | `apps/client/src/app/ModelRoster.test.ts` |
| `??` | `apps/client/src/app/ModelRoster.ts` |
| `??` | `apps/client/src/app/ModelSelector.test.ts` |
| `??` | `apps/client/src/app/ModelSelector.ts` |
| `??` | `apps/client/src/app/StartPointPicker.css` |
| `??` | `apps/client/src/drink-thumb-preview.ts` |
| `??` | `apps/client/src/game/buildings/ActivityAnchors.test.ts` |
| `??` | `apps/client/src/game/chat/ChatController.test.ts` |
| `??` | `apps/client/src/game/chat/ChatController.ts` |
| `??` | `apps/client/src/game/dev/RoomDraft.test.ts` |
| `??` | `apps/client/src/game/dev/RoomDraft.ts` |
| `??` | `apps/client/src/game/dev/RoomEditor.css` |
| `??` | `apps/client/src/game/dev/RoomEditor.ts` |
| `??` | `apps/client/src/game/economy/Dynamite.ts` |
| `??` | `apps/client/src/game/economy/HotelAtm.test.ts` |
| `??` | `apps/client/src/game/economy/LocalGameDay.ts` |
| `??` | `apps/client/src/game/input/FootControls.test.ts` |
| `??` | `apps/client/src/game/input/FootControls.ts` |
| `??` | `apps/client/src/game/interaction/FallbackMenu.test.ts` |
| `??` | `apps/client/src/game/interiors/BartenderMotion.ts` |
| `??` | `apps/client/src/game/interiors/BartenderSkin.ts` |
| `??` | `apps/client/src/game/interiors/BuildingFloors.ts` |
| `??` | `apps/client/src/game/interiors/DynamiteModel.ts` |
| `??` | `apps/client/src/game/interiors/HotelCoffeeTable.ts` |
| `??` | `apps/client/src/game/interiors/HotelLobbyFurniture.ts` |
| `??` | `apps/client/src/game/interiors/HotelRoomNumbers.ts` |
| `??` | `apps/client/src/game/interiors/HotelUpperFurniture.ts` |
| `??` | `apps/client/src/game/interiors/HotelWallDecor.ts` |
| `??` | `apps/client/src/game/interiors/InteriorVisitorMotion.ts` |
| `??` | `apps/client/src/game/interiors/LobbySeating.ts` |
| `??` | `apps/client/src/game/interiors/SaloonFlirtShot.ts` |
| `??` | `apps/client/src/game/interiors/SaloonService.ts` |
| `??` | `apps/client/src/game/interiors/SmartMeshPose.ts` |
| `??` | `apps/client/src/game/minigames/GolfIntegration.test.ts` |
| `??` | `apps/client/src/game/minigames/MinigameGuide.test.ts` |
| `??` | `apps/client/src/game/minigames/MinigameGuide.ts` |
| `??` | `apps/client/src/game/minigames/UnoIntegration.test.ts` |
| `??` | `apps/client/src/game/minigames/darts/AimMotion.test.ts` |
| `??` | `apps/client/src/game/minigames/darts/AimMotion.ts` |
| `??` | `apps/client/src/game/minigames/darts/Darts301.css` |
| `??` | `apps/client/src/game/minigames/darts/Darts301.test.ts` |
| `??` | `apps/client/src/game/minigames/darts/Darts301.ts` |
| `??` | `apps/client/src/game/minigames/darts/DartsScene.ts` |
| `??` | `apps/client/src/game/minigames/darts/StandardRules.test.ts` |
| `??` | `apps/client/src/game/minigames/darts/StandardRules.ts` |
| `??` | `apps/client/src/game/minigames/darts/ThrowGesture.test.ts` |
| `??` | `apps/client/src/game/minigames/darts/ThrowGesture.ts` |
| `??` | `apps/client/src/game/minigames/darts/ThrowProfile.test.ts` |
| `??` | `apps/client/src/game/minigames/darts/ThrowProfile.ts` |
| `??` | `apps/client/src/game/minigames/duel/definition.ts` |
| `??` | `apps/client/src/game/minigames/imported-map/BoostOrientation.test.ts` |
| `??` | `apps/client/src/game/minigames/imported-map/CourseGeometry.test.ts` |
| `??` | `apps/client/src/game/minigames/imported-map/CourseGeometry.ts` |
| `??` | `apps/client/src/game/minigames/imported-map/Courses.test.ts` |
| `??` | `apps/client/src/game/minigames/imported-map/HeightGrid.test.ts` |
| `??` | `apps/client/src/game/minigames/imported-map/HeightGrid.ts` |
| `??` | `apps/client/src/game/minigames/imported-map/ValentineMapBridge.ts` |
| `??` | `apps/client/src/game/minigames/imported/ImportedGameHost.test.ts` |
| `??` | `apps/client/src/game/minigames/imported/ImportedGameHost.ts` |
| `??` | `apps/client/src/game/minigames/maexchen/MaexchenGame.test.ts` |
| `??` | `apps/client/src/game/minigames/maexchen/MaexchenGame.ts` |
| `??` | `apps/client/src/game/minigames/maexchen/MaexchenRules.test.ts` |
| `??` | `apps/client/src/game/minigames/maexchen/MaexchenRules.ts` |
| `??` | `apps/client/src/game/minigames/maexchen/definition.ts` |
| `??` | `apps/client/src/game/minigames/poker/Poker.css` |
| `??` | `apps/client/src/game/minigames/poker/PokerScene.ts` |
| `??` | `apps/client/src/game/minigames/poker/PokerView.test.ts` |
| `??` | `apps/client/src/game/minigames/poker/PokerView.ts` |
| `??` | `apps/client/src/game/minigames/skat/Skat.css` |
| `??` | `apps/client/src/game/minigames/skat/SkatGame.test.ts` |
| `??` | `apps/client/src/game/minigames/skat/SkatGame.ts` |
| `??` | `apps/client/src/game/minigames/skat/SkatRules.test.ts` |
| `??` | `apps/client/src/game/minigames/skat/SkatRules.ts` |
| `??` | `apps/client/src/game/minigames/skat/definition.ts` |
| `??` | `apps/client/src/game/minigames/valentine-kart/definition.ts` |
| `??` | `apps/client/src/game/minigames/wettsaufen/DuelActor.ts` |
| `??` | `apps/client/src/game/minigames/wettsaufen/Wettsaufen.css` |
| `??` | `apps/client/src/game/minigames/wettsaufen/WettsaufenStage.ts` |
| `??` | `apps/client/src/game/npcs/GunsmithActor.ts` |
| `??` | `apps/client/src/game/npcs/WalkingPedestrian.test.ts` |
| `??` | `apps/client/src/game/npcs/WalkingPedestrian.ts` |
| `??` | `apps/client/src/game/player/ArmReach.ts` |
| `??` | `apps/client/src/game/player/CameraFrustum.test.ts` |
| `??` | `apps/client/src/game/player/CowboyAvatar.test.ts` |
| `??` | `apps/client/src/game/player/CowboyAvatar.ts` |
| `??` | `apps/client/src/game/player/ValentineStartPoints.test.ts` |
| `??` | `apps/client/src/game/player/ValentineStartPoints.ts` |
| `??` | `apps/client/src/game/sessions/PrivateSessionController.test.ts` |
| `??` | `apps/client/src/game/sessions/PrivateSessionController.ts` |
| `??` | `apps/client/src/game/venues/BarAnimationController.test.ts` |
| `??` | `apps/client/src/game/venues/BarAnimationController.ts` |
| `??` | `apps/client/src/game/venues/BarnFindPatina.test.ts` |
| `??` | `apps/client/src/game/venues/BarnFindPatina.ts` |
| `??` | `apps/client/src/game/venues/CinemaProjection.test.ts` |
| `??` | `apps/client/src/game/venues/CinemaScreen.test.ts` |
| `??` | `apps/client/src/game/venues/CinemaScreen.ts` |
| `??` | `apps/client/src/game/venues/HotelAtm.ts` |
| `??` | `apps/client/src/game/venues/HotelBedTimeline.test.ts` |
| `??` | `apps/client/src/game/venues/HotelBedTimeline.ts` |
| `??` | `apps/client/src/game/venues/HotelMoneyThrow.ts` |
| `??` | `apps/client/src/game/venues/HotelNudityTint.test.ts` |
| `??` | `apps/client/src/game/venues/HotelNudityTint.ts` |
| `??` | `apps/client/src/game/venues/HotelScene.test.ts` |
| `??` | `apps/client/src/game/venues/HotelScene.ts` |
| `??` | `apps/client/src/game/venues/HotelSceneAudio.ts` |
| `??` | `apps/client/src/game/venues/HotelUndressProps.ts` |
| `??` | `apps/client/src/game/venues/JailPrisonerDialog.test.ts` |
| `??` | `apps/client/src/game/venues/JailPrisonerDialog.ts` |
| `??` | `apps/client/src/game/venues/MazdaVehicleAudio.ts` |
| `??` | `apps/client/src/game/venues/MazdaVehicleController.test.ts` |
| `??` | `apps/client/src/game/venues/MazdaVehicleController.ts` |
| `??` | `apps/client/src/game/venues/MazdaVehicleDialog.test.ts` |
| `??` | `apps/client/src/game/venues/MazdaVehicleDialog.ts` |
| `??` | `apps/client/src/game/venues/MusicPlayer.test.ts` |
| `??` | `apps/client/src/game/venues/SaloonArtwork.test.ts` |
| `??` | `apps/client/src/game/venues/SaloonArtwork.ts` |
| `??` | `apps/client/src/game/venues/ShedRollerDoor.test.ts` |
| `??` | `apps/client/src/game/venues/ShedRollerDoor.ts` |
| `??` | `apps/client/src/game/venues/SparkEmitter.test.ts` |
| `??` | `apps/client/src/game/venues/SparkEmitter.ts` |
| `??` | `apps/client/src/game/venues/StationDesk.test.ts` |
| `??` | `apps/client/src/game/venues/StationDesk.ts` |
| `??` | `apps/client/src/game/venues/VehicleEscortService.test.ts` |
| `??` | `apps/client/src/game/venues/VehicleEscortService.ts` |
| `??` | `apps/client/src/game/venues/VenueDialog.test.ts` |
| `??` | `apps/client/src/game/world/GroundedModel.test.ts` |
| `??` | `apps/client/src/game/world/GroundedModel.ts` |
| `??` | `apps/client/src/game/world/LiveFeedbackAccess.test.ts` |
| `??` | `apps/client/src/game/world/PhotoMaterialPalette.test.ts` |
| `??` | `apps/client/src/game/world/PhotoMaterialPalette.ts` |
| `??` | `apps/client/src/game/world/SourceModelVisibility.test.ts` |
| `??` | `apps/client/src/game/world/SourceModelVisibility.ts` |
| `??` | `apps/client/src/menu-features.test.ts` |
| `??` | `apps/client/src/menu.test.ts` |
| `??` | `apps/client/src/minigamesManager.ts` |
| `??` | `apps/server/src/rooms/ChatModeration.test.ts` |
| `??` | `apps/server/src/rooms/HorseRaceRoom.test.ts` |
| `??` | `apps/server/src/rooms/HorseRaceRoom.ts` |
| `??` | `apps/server/src/rooms/PrivateSession.test.ts` |
| `??` | `apps/server/src/rooms/PrivateSessionRoom.ts` |
| `??` | `apps/server/src/rooms/Reconnection.test.ts` |
| `??` | `apps/server/src/rooms/SocialHubCapabilityMatrix.test.ts` |
| `??` | `apps/server/src/rooms/TwoClientFoundation.test.ts` |
| `??` | `batch_rig_animals.py` |
| `??` | `batch_rig_animals_report.json` |
| `??` | `batch_rig_report.json` |
| `??` | `batch_rig_threejs.py` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Harlequin Frau/chrome_FKHjDCj9L9.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Harlequin Frau/chrome_elhBsaR5dV.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Harlequin Frau/chrome_w2uvIwzliN.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Harlequin Frau/tripo-t-pose-front-2026-11-12.webp"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Hotel Lobby Dame/chrome_f1NqpVqXNr.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Hotel Lobby Dame/tripo-t-pose-front-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Hotel Lobby Dame/tripo-t-pose-front-v2-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Krankenschwester/chrome_6Tq1zndCYR.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Krankenschwester/chrome_YAdeSfYMJr.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Krankenschwester/chrome_d78o3T4bEZ.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Krankenschwester/tripo-t-pose-front-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Polizistin/chrome_B8Byz8NWMB.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Polizistin/tripo-t-pose-front-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Polizistin/tripo-t-pose-front-v2-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Statistin/chrome_W9NOgt2WTM.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Statistin/chrome_YjNkR7mv9P.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Statistin/chrome_ex4Gygbc6C.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Statistin/tripo-t-pose-front-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Bend_Over_20261112_80dbe4d6/Meshy_AI_Animation_Male_Bend_Over_Pick_Up_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Flirty_Strut_20261112_6e44ce2f/Meshy_AI_Animation_Flirty_Strut_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Rigged_20261112_animate_6fa66319/Meshy_AI_Animation_Flirty_Strut_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Rigged_20261112_animate_6fa66319/Meshy_AI_Animation_Male_Bend_Over_Pick_Up_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Rigged_20261112_animate_6fa66319/Meshy_AI_Animation_Running_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Rigged_20261112_animate_6fa66319/Meshy_AI_Animation_Walking_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Woman_Model_20261112_image-to-3d-texture_00ded8e7/Meshy_AI_model.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/chrome_LyiTeqxO8R.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/chrome_oUwtSKLeW0.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/chrome_u9xCGhwoER.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 2/chrome_eNUeo9fLHr.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 2/chrome_il6EJDTOcc.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 2/chrome_wZ1NTTq65j.png"` |
| `??` | `"data/reference/3D modelle/New gens/Hot Nurse.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Hotel Lobby woman v1.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Hotel Lobby woman v2.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Police Woman black cloth.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Anime Girl 1.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Leather Fashion Girl - Meshy Rigged & Animated.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Leather Fashion Girl - Meshy Running.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Leather Fashion Girl - Meshy Walking.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Leather Fashion Girl.glb"` |
| `??` | `"data/reference/3D modelle/smart-mesh/Bar keeperin.glb"` |
| `??` | `"data/reference/3D modelle/smart-mesh/Hotel Besucherin.glb"` |
| `??` | `"data/reference/3D modelle/smart-mesh/police woman.glb"` |
| `??` | `data/reference/minigames/color-cards/README.md` |
| `??` | `data/reference/minigames/color-cards/dependencies.json` |
| `??` | `data/reference/minigames/color-cards/import-provenance.json` |
| `??` | `data/reference/minigames/darts/variants/saloon-301.json` |
| `??` | `data/reference/minigames/duel/game.json` |
| `??` | `data/reference/minigames/duel/variants/artillery-outlaws.json` |
| `??` | `data/reference/minigames/imported/README.md` |
| `??` | `data/reference/minigames/imported/four-export-provenance.json` |
| `??` | `data/reference/minigames/imported/tailwind-input.css` |
| `??` | `data/reference/minigames/maexchen/variants/valentine-maexchen-practice.json` |
| `??` | `data/reference/minigames/poker/visuals/evoplay-umsetzung-2026-10-28.md` |
| `??` | `data/reference/minigames/skat/variants/valentine-skat-table.json` |
| `??` | `data/reference/minigames/valentine-courses/README.md` |
| `??` | `data/reference/minigames/valentine-courses/courses.json` |
| `??` | `data/reference/minigames/valentine-courses/kart-geometry.svg` |
| `??` | `data/reference/minigames/valentine-courses/runtime-provenance.json` |
| `??` | `data/reference/minigames/valentine-courses/terrain-support.json` |
| `??` | `data/reference/minigames/valentine-courses/validation.json` |
| `??` | `data/reference/minigames/valentine-kart/game.json` |
| `??` | `data/reference/minigames/valentine-kart/variants/valentine-routes.json` |
| `??` | `data/reference/player-models/sources.json` |
| `??` | `data/reference/player-models/variants.json` |
| `??` | `data/reference/valentine/auction-gate-source.json` |
| `??` | `data/reference/valentine/buildings/church-furnishings-source.json` |
| `??` | `data/reference/valentine/buildings/doctor-yard-map-shed/building.json` |
| `??` | `data/reference/valentine/buildings/doctor-yard-map-shed/floors/ground.json` |
| `??` | `data/reference/valentine/buildings/interior-materials-source.json` |
| `??` | `data/reference/valentine/buildings/main-street-map-house/building.json` |
| `??` | `data/reference/valentine/buildings/main-street-map-house/floors/ground.json` |
| `??` | `data/reference/valentine/buildings/northwest-farm-map-shed/building.json` |
| `??` | `data/reference/valentine/buildings/northwest-farm-map-shed/floors/ground.json` |
| `??` | `data/reference/valentine/buildings/residential-visuals-source.json` |
| `??` | `data/reference/valentine/buildings/store-yard-map-shed/building.json` |
| `??` | `data/reference/valentine/buildings/store-yard-map-shed/floors/ground.json` |
| `??` | `data/reference/valentine/buildings/val-07-magiclantern-ext/visuals/source-albedos.json` |
| `??` | `data/reference/valentine/level-design.json` |
| `??` | `data/reference/valentine/map-geometry-repairs.json` |
| `??` | `data/reference/valentine/map-symbol-review.json` |
| `??` | `data/reference/valentine/photo-material-palettes.json` |
| `??` | `data/reference/valentine/source-model-visibility.json` |
| `??` | `data/reference/valentine/source-prop-adaptations.json` |
| `??` | `docs/Linear-Pending.md` |
| `??` | `docs/SYSTEM-PROMPT-GAMEDEV.md` |
| `??` | `docs/Valentine-App-Planung-2026-10-17.md` |
| `??` | `docs/Valentine-Benoetigte-Zuarbeit-2026-10-17.md` |
| `??` | `docs/Valentine-Nebenaufgaben-2026-10-17.md` |
| `??` | `docs/Valentine-Terrain-Batch06-2026-10-17.json` |
| `??` | `docs/Valentine-Terrain-Batch06-2026-10-17.md` |
| `??` | `docs/Valentine-Terrain-Batch07-2026-10-17.json` |
| `??` | `docs/Valentine-Terrain-Batch07-2026-10-17.md` |
| `??` | `docs/Valentine-Terrain-Batch08-2026-10-17.json` |
| `??` | `docs/Valentine-Terrain-Batch08-2026-10-17.md` |
| `??` | `docs/planning/App-Architecture-2026-10-17.md` |
| `??` | `docs/planning/App-Concept-Validation-2026-10-17.md` |
| `??` | `docs/planning/App-Screens-2026-10-17.md` |
| `??` | `docs/planning/App-Settings-2026-10-17.md` |
| `??` | `docs/planning/Feedback-Auswertung-2026-10-18.md` |
| `??` | `docs/planning/Frontier-Shell-Validation-2026-10-17.md` |
| `??` | `docs/planning/Gemini-Minigame-Integration-2026-10-28.md` |
| `??` | `docs/planning/Input-Guards-Audit-2026-10-17.md` |
| `??` | `docs/planning/Input-Guards-Audit-Followup-2026-10-31.md` |
| `??` | `docs/planning/Interior-Sources-2026-10-18.md` |
| `??` | `docs/planning/Investigation-P1-P8-2026-10-18.md` |
| `??` | `docs/planning/Media-Feasibility-2026-10-17.md` |
| `??` | `docs/planning/Media-Provider-Update-2026-10-17.md` |
| `??` | `docs/planning/Minigames-Spezifikation-Valentine.md` |
| `??` | `docs/planning/Musik-Anbieter-Test-2026-10-19.md` |
| `??` | `docs/planning/Nachtarbeit-Spielbarkeit-2026-10-18.md` |
| `??` | `docs/planning/Occlusion-Isolation-Validation-2026-10-18.md` |
| `??` | `docs/planning/Performance-Proximity-Validation-2026-10-18.md` |
| `??` | `docs/planning/Porch-Interior-Revision-2026-10-18.md` |
| `??` | `docs/planning/Recovery-Menu-Validation-2026-10-18.md` |
| `??` | `docs/planning/Saloon-Originalassets-2026-10-18.md` |
| `??` | `docs/planning/Stitch-Visual-Followup-2026-10-19.md` |
| `??` | `docs/planning/Valentine-Activities-2026-10-17.md` |
| `??` | `docs/planning/Valentine-Avatar-Spielorte-2026-10-29.md` |
| `??` | `docs/planning/Valentine-Browsermarkierungen-2026-10-28.md` |
| `??` | `docs/planning/Valentine-Geometrie-Gesamtabgleich-2026-10-27.md` |
| `??` | `docs/planning/Valentine-Hotel-Dressing-Freigabe-2026-10-21.md` |
| `??` | `docs/planning/Valentine-Innenraum-Bestand-2026-10-18.md` |
| `??` | `docs/planning/Valentine-Level-Design-2026-10-27.md` |
| `??` | `docs/planning/Valentine-Livefeedback-2026-11-08.md` |
| `??` | `docs/planning/Valentine-Livery-Browserfeedback-2026-10-27.md` |
| `??` | `docs/planning/Valentine-Milestone-Roadmap-2026-10-17.md` |
| `??` | `docs/planning/Valentine-Spielbarkeit-Kamera-2026-10-29.md` |
| `??` | `docs/planning/Venue-Interaktionen-2026-10-19.md` |
| `??` | `docs/planning/Zuarbeit-Saloon-Bank-2026-10-19.md` |
| `??` | `docs/planning/evidence/feedback-intake-2026-10-18.json` |
| `??` | `docs/planning/evidence/frontier-shell-2026-10-17.json` |
| `??` | `docs/planning/evidence/input-guards-2026-10-17.json` |
| `??` | `docs/planning/evidence/interior-sources-2026-10-18.json` |
| `??` | `docs/planning/evidence/investigation-p1-p8-2026-10-18.json` |
| `??` | `docs/planning/evidence/linear-roadmap-2026-10-17.json` |
| `??` | `docs/planning/evidence/linear-roadmap-final-2026-10-17.json` |
| `??` | `docs/planning/evidence/occlusion-isolation-2026-10-18.json` |
| `??` | `docs/planning/evidence/openiv-l09-hd-catalog-2026-10-17.json` |
| `??` | `docs/planning/evidence/openiv-visible-names-2026-10-17.json` |
| `??` | `docs/planning/evidence/performance-proximity-2026-10-18.json` |
| `??` | `docs/planning/evidence/recovery-menu-2026-10-18.json` |
| `??` | `docs/planning/evidence/stitch-inventory-2026-10-17.json` |
| `??` | `docs/runbooks/player-models.md` |
| `??` | `docs/runbooks/valentine-issue-remediation.md` |
| `??` | `docs/specifications/tripo-asset-generation-catalog.md` |
| `??` | `docs/superpowers/plans/2026-10-17-app-concept.md` |
| `??` | `docs/superpowers/plans/2026-10-17-input-guards.md` |
| `??` | `docs/superpowers/plans/2026-10-17-terrain-stitch-followup.md` |
| `??` | `docs/superpowers/plans/2026-10-17-valentine-boundary.md` |
| `??` | `docs/superpowers/plans/2026-10-17-valentine-issue-remediation.md` |
| `??` | `docs/superpowers/plans/2026-10-18-minigame-registry.md` |
| `??` | `docs/superpowers/plans/2026-10-18-night-playability.md` |
| `??` | `docs/superpowers/plans/2026-10-18-occlusion-isolation.md` |
| `??` | `docs/superpowers/plans/2026-10-18-raycast-proximity.md` |
| `??` | `docs/superpowers/plans/2026-10-18-recovery-menu.md` |
| `??` | `docs/superpowers/plans/2026-10-19-valentine-area-expansion.md` |
| `??` | `docs/superpowers/plans/2026-10-19-venue-interactions.md` |
| `??` | `docs/superpowers/plans/2026-10-27-horse-race-visual-action.md` |
| `??` | `docs/superpowers/plans/2026-10-27-valentine-kart-snes.md` |
| `??` | `model_walker_preview.html` |
| `??` | `packages/shared/src/moderation.ts` |
| `??` | `scratch/3d_generation_submitted.png` |
| `??` | `scratch/3d_model_generation_started.png` |
| `??` | `scratch/after_click_3d_gen.png` |
| `??` | `scratch/after_click_thumb.png` |
| `??` | `scratch/after_click_white_circle.png` |
| `??` | `scratch/after_explicit_click.png` |
| `??` | `scratch/after_force_click.png` |
| `??` | `scratch/after_navy_revolver_gen.png` |
| `??` | `scratch/after_uploading_ref_image.png` |
| `??` | `scratch/check_active_tab.mjs` |
| `??` | `scratch/check_after_click.mjs` |
| `??` | `scratch/check_export_btn.mjs` |
| `??` | `scratch/check_image_gen_progress.mjs` |
| `??` | `scratch/check_mazda_progress.mjs` |
| `??` | `scratch/check_page.mjs` |
| `??` | `scratch/check_ready_for_texture.mjs` |
| `??` | `scratch/check_rhd_images.mjs` |
| `??` | `scratch/check_viewport.mjs` |
| `??` | `scratch/check_weapons_gen_status.mjs` |
| `??` | `scratch/click_gen_explicit.mjs` |
| `??` | `scratch/click_generate_3d.mjs` |
| `??` | `scratch/click_textur_tool.mjs` |
| `??` | `scratch/click_texture_thumb.mjs` |
| `??` | `scratch/comment_linear_mazda.mjs` |
| `??` | `scratch/create-mazda-issue.mjs` |
| `??` | `scratch/create-sheriff-cells-issue.mjs` |
| `??` | `scratch/create_saloon_drinks_issue.mjs` |
| `??` | `scratch/current_tripo_view.png` |
| `??` | `scratch/current_user_active_page.png` |
| `??` | `scratch/dev-client.log.err` |
| `??` | `scratch/direct_model_gen.mjs` |
| `??` | `scratch/download_base_glb.mjs` |
| `??` | `scratch/download_candidates.mjs` |
| `??` | `scratch/download_generated_image.mjs` |
| `??` | `scratch/export_chewing_tobacco.mjs` |
| `??` | `scratch/export_dialog_view.png` |
| `??` | `scratch/export_remaining_models.mjs` |
| `??` | `scratch/find_and_click_gen.mjs` |
| `??` | `scratch/find_bottom_center_elements.mjs` |
| `??` | `scratch/find_pencil_tab.mjs` |
| `??` | `scratch/force_click_gen.mjs` |
| `??` | `scratch/generate_mazda_model.mjs` |
| `??` | `scratch/generate_mazda_with_interior.mjs` |
| `??` | `scratch/generate_rhd_weathered_mazda.mjs` |
| `??` | `scratch/german_lhd_3d_started.png` |
| `??` | `scratch/german_lhd_model_generating.png` |
| `??` | `scratch/german_lhd_uploaded_preview.png` |
| `??` | `scratch/get-milestones.mjs` |
| `??` | `scratch/go_to_model_and_upload.mjs` |
| `??` | `scratch/h4r142-acceptance.mjs` |
| `??` | `scratch/h4r142-browser.mjs` |
| `??` | `scratch/h4r142-visibility.mjs` |
| `??` | `scratch/h4r143-mosaic.mjs` |
| `??` | `scratch/h4r144-bed-qa.mjs` |
| `??` | `scratch/image_gen_status.png` |
| `??` | `scratch/image_gen_submitted.png` |
| `??` | `scratch/inspect-glb.py` |
| `??` | `scratch/inspect-tripo-mazda.mjs` |
| `??` | `scratch/inspect_active_drawer.mjs` |
| `??` | `scratch/inspect_all_drawer_models.mjs` |
| `??` | `scratch/inspect_all_ready_models.mjs` |
| `??` | `scratch/inspect_and_export_all_batch.mjs` |
| `??` | `scratch/inspect_bottom_bar.mjs` |
| `??` | `scratch/inspect_current_segmentation_btns.mjs` |
| `??` | `scratch/inspect_far_sidebar.mjs` |
| `??` | `scratch/inspect_gallery_cards.mjs` |
| `??` | `scratch/inspect_generate_page.mjs` |
| `??` | `scratch/inspect_glb.mjs` |
| `??` | `scratch/inspect_image_gen_panel.mjs` |
| `??` | `scratch/inspect_shading_circles.mjs` |
| `??` | `scratch/inspect_text_mode.mjs` |
| `??` | `scratch/inspect_textur_and_shading.mjs` |
| `??` | `scratch/inspect_textur_click.mjs` |
| `??` | `scratch/inspect_texture_panel.mjs` |
| `??` | `scratch/inspect_texture_tab0.mjs` |
| `??` | `scratch/inspect_texture_tab2.mjs` |
| `??` | `scratch/inspect_tripo_bild.mjs` |
| `??` | `scratch/inspect_tripo_car_assets.mjs` |
| `??` | `scratch/inspect_tripo_car_ui.mjs` |
| `??` | `scratch/inspect_tripo_switches.mjs` |
| `??` | `scratch/inspect_tripo_tabs.mjs` |
| `??` | `scratch/inspect_tripo_tasks.mjs` |
| `??` | `scratch/linear_update_comments.mjs` |
| `??` | `scratch/mazda_323f_base_interior.glb` |
| `??` | `scratch/mazda_323f_german_heavily_weathered.png` |
| `??` | `scratch/mazda_323f_rhd_heavily_weathered.png` |
| `??` | `scratch/mazda_generation_started.png` |
| `??` | `scratch/mazda_interior_generation_started.png` |
| `??` | `scratch/mazda_monitor_current.png` |
| `??` | `scratch/mazda_progress.png` |
| `??` | `scratch/mazda_weathered_0.png` |
| `??` | `scratch/mazda_weathered_1.png` |
| `??` | `scratch/mazda_weathered_generated.png` |
| `??` | `scratch/model_gen_in_progress.png` |
| `??` | `scratch/model_tab_with_weathered_car.png` |
| `??` | `scratch/model_workspace_after_upload.png` |
| `??` | `scratch/model_workspace_uploaded.png` |
| `??` | `scratch/monitor_part_generation.mjs` |
| `??` | `scratch/post_linear_comment.mjs` |
| `??` | `scratch/post_linear_comments.mjs` |
| `??` | `scratch/prepare-prisoners.mjs` |
| `??` | `scratch/prepare_german_weathered_mazda.py` |
| `??` | `scratch/probe-animals.py` |
| `??` | `scratch/queue_missing_drinks.mjs` |
| `??` | `scratch/queue_missing_two.mjs` |
| `??` | `scratch/queued_drinks.json` |
| `??` | `scratch/rhd_3d_generation_started.png` |
| `??` | `scratch/rhd_mazda_0.png` |
| `??` | `scratch/rhd_mazda_1.png` |
| `??` | `scratch/rhd_mazda_2.png` |
| `??` | `scratch/rhd_mazda_3.png` |
| `??` | `scratch/rhd_uploaded_to_model_workspace.png` |
| `??` | `scratch/rhd_weathered_gen_submitted.png` |
| `??` | `scratch/run_actual_german_model.mjs` |
| `??` | `scratch/run_image_to_3d_final.mjs` |
| `??` | `scratch/run_segmentation.mjs` |
| `??` | `scratch/run_texture_generation.mjs` |
| `??` | `scratch/segmentation_current_view.png` |
| `??` | `scratch/segmentation_in_action.png` |
| `??` | `scratch/segmentation_ready.png` |
| `??` | `scratch/segmentation_running.png` |
| `??` | `scratch/serve-preview.mjs` |
| `??` | `scratch/set_mazda_done.mjs` |
| `??` | `scratch/submit_weathered_image_gen.mjs` |
| `??` | `scratch/test_add_image_tab.mjs` |
| `??` | `scratch/test_click_pen.mjs` |
| `??` | `scratch/test_export_click.mjs` |
| `??` | `scratch/test_export_one.mjs` |
| `??` | `scratch/test_second_gen.mjs` |
| `??` | `scratch/test_shading_mode.mjs` |
| `??` | `scratch/test_start_text_gen.mjs` |
| `??` | `scratch/test_tripo_image_upload.mjs` |
| `??` | `scratch/text_mode_open.png` |
| `??` | `scratch/textur_ready_to_gen.png` |
| `??` | `scratch/textur_tab0_view.png` |
| `??` | `scratch/textur_tab2_view.png` |
| `??` | `scratch/textur_workspace_view.png` |
| `??` | `scratch/texture_gen_submitted.png` |
| `??` | `scratch/textured_mazda_completed.png` |
| `??` | `scratch/trigger_rhd_3d_generation.mjs` |
| `??` | `scratch/trigger_segmentation_start.mjs` |
| `??` | `scratch/tripo_add_image_view.png` |
| `??` | `scratch/tripo_assets_page.png` |
| `??` | `scratch/tripo_current_state.png` |
| `??` | `scratch/tripo_full_view.png` |
| `??` | `scratch/tripo_workspace_generate.png` |
| `??` | `scratch/update_menu.mjs` |
| `??` | `scratch/update_obsidian_status.mjs` |
| `??` | `scratch/update_tripo_catalog.mjs` |
| `??` | `scratch/update_wettsaufen_test.cjs` |
| `??` | `scratch/upload_and_gen_3d_model.mjs` |
| `??` | `scratch/upload_rhd_weathered_to_tripo3d.mjs` |
| `??` | `scratch/verify-Male-elk-3d-model/posed.png` |
| `??` | `scratch/verify-Male-elk-3d-model/rest.png` |
| `??` | `scratch/verify-animal-pose.py` |
| `??` | `scratch/verify-anime-girl/posed.png` |
| `??` | `scratch/verify-anime-girl/rest.png` |
| `??` | `scratch/verify-domestic-cat-3d-model/posed.png` |
| `??` | `scratch/verify-domestic-cat-3d-model/rest.png` |
| `??` | `scratch/verify-elk2/posed.png` |
| `??` | `scratch/verify-elk2/rest.png` |
| `??` | `scratch/verify-hedgehog-3d-model/posed.png` |
| `??` | `scratch/verify-hedgehog-3d-model/rest.png` |
| `??` | `scratch/verify-hog2/posed.png` |
| `??` | `scratch/verify-hog2/rest.png` |
| `??` | `scratch/verify-hog3/posed.png` |
| `??` | `scratch/verify-hog3/rest.png` |
| `??` | `scratch/verify-horse/posed.png` |
| `??` | `scratch/verify-horse/rest.png` |
| `??` | `scratch/verify-knight/posed.png` |
| `??` | `scratch/verify-knight/rest.png` |
| `??` | `scratch/verify-rig-pose.py` |
| `??` | `scratch/viewport_details.png` |
| `??` | `scratch/wait_for_mazda.mjs` |
| `??` | `scratch/wait_for_segmented_model.mjs` |
| `??` | `scratch/wait_for_textured_mazda.mjs` |
| `??` | `scratch/weather_mazda_image.py` |
| `??` | `scripts/animate-npc-blender.py` |
| `??` | `scripts/attach-source-model-masks.py` |
| `??` | `scripts/audit-active-inputs.mjs` |
| `??` | `scripts/audit-auction-appearance.mjs` |
| `??` | `scripts/audit-auction-fixture-collision.mjs` |
| `??` | `scripts/audit-building-access.mjs` |
| `??` | `scripts/audit-chapel-fixture-collision.mjs` |
| `??` | `scripts/audit-level-clearance.mjs` |
| `??` | `scripts/audit-map-building-overlap.mjs` |
| `??` | `scripts/audit-map-geometry.mjs` |
| `??` | `scripts/audit-northern-walkability.mjs` |
| `??` | `scripts/audit-yard-fence-solidity.mjs` |
| `??` | `scripts/automate-tripo-studio.mjs` |
| `??` | `scripts/batch-generate-all-models.mjs` |
| `??` | `scripts/batch-generate-textures.mjs` |
| `??` | `scripts/bend-npc-arms-blender.py` |
| `??` | `scripts/build-gunsmith-npc.mjs` |
| `??` | `scripts/connect-playable-minigames.mjs` |
| `??` | `scripts/create-new-issues.mjs` |
| `??` | `scripts/e2e-activity-entries.mjs` |
| `??` | `scripts/e2e-app-concept.mjs` |
| `??` | `scripts/e2e-area-expansion.mjs` |
| `??` | `scripts/e2e-auction-shells.mjs` |
| `??` | `scripts/e2e-authored-dressing-candidate.mjs` |
| `??` | `scripts/e2e-bank-context.mjs` |
| `??` | `scripts/e2e-boundary-terrain-06.mjs` |
| `??` | `scripts/e2e-boundary-terrain-07.mjs` |
| `??` | `scripts/e2e-boundary-terrain-08.mjs` |
| `??` | `scripts/e2e-camera-access-feedback.mjs` |
| `??` | `scripts/e2e-chapel-fixtures.mjs` |
| `??` | `scripts/e2e-cinema-projection.mjs` |
| `??` | `scripts/e2e-context-interiors.mjs` |
| `??` | `scripts/e2e-doctor-shed-barn.mjs` |
| `??` | `scripts/e2e-escape-menu.mjs` |
| `??` | `scripts/e2e-fence-clearance.mjs` |
| `??` | `scripts/e2e-frontier-feedback.mjs` |
| `??` | `scripts/e2e-frontier-layout.mjs` |
| `??` | `scripts/e2e-frontier-shell.mjs` |
| `??` | `scripts/e2e-gate-visual.mjs` |
| `??` | `scripts/e2e-input-guards.mjs` |
| `??` | `scripts/e2e-interior-assets-lifecycle.mjs` |
| `??` | `scripts/e2e-livefeedback-distant-movement.mjs` |
| `??` | `scripts/e2e-livefeedback-saloon.mjs` |
| `??` | `scripts/e2e-livery-feedback.mjs` |
| `??` | `scripts/e2e-map-delivery.mjs` |
| `??` | `scripts/e2e-map-graded-roads.mjs` |
| `??` | `scripts/e2e-mazda-escort.mjs` |
| `??` | `scripts/e2e-minigame-map-support.mjs` |
| `??` | `scripts/e2e-model-selector.mjs` |
| `??` | `scripts/e2e-music-providers.mjs` |
| `??` | `scripts/e2e-night-playability.mjs` |
| `??` | `scripts/e2e-night-production.mjs` |
| `??` | `scripts/e2e-northern-house-lane.mjs` |
| `??` | `scripts/e2e-northern-props.mjs` |
| `??` | `scripts/e2e-northwest-yard.mjs` |
| `??` | `scripts/e2e-occlusion-isolation.mjs` |
| `??` | `scripts/e2e-porch-revision.mjs` |
| `??` | `scripts/e2e-proximity-occlusion.mjs` |
| `??` | `scripts/e2e-residential-room-routes.mjs` |
| `??` | `scripts/e2e-road-endpoint.mjs` |
| `??` | `scripts/e2e-road-recovery.mjs` |
| `??` | `scripts/e2e-room-materials.mjs` |
| `??` | `scripts/e2e-saloon-interior.mjs` |
| `??` | `scripts/e2e-second-saloon-photo.mjs` |
| `??` | `scripts/e2e-solo-start-points.mjs` |
| `??` | `scripts/e2e-stitch-style.mjs` |
| `??` | `scripts/e2e-terrain-gaps.mjs` |
| `??` | `scripts/e2e-town-model-masks.mjs` |
| `??` | `scripts/e2e-town-walk.mjs` |
| `??` | `scripts/e2e-valentine-boundary.mjs` |
| `??` | `scripts/e2e-valentine-issues.mjs` |
| `??` | `scripts/e2e-venue-interactions.mjs` |
| `??` | `scripts/e2e-visible-door-feedback.mjs` |
| `??` | `scripts/e2e-wasd-access.mjs` |
| `??` | `scripts/e2e-wasd-floors.mjs` |
| `??` | `scripts/e2e-yard-gates.mjs` |
| `??` | `scripts/export-mazda.mjs` |
| `??` | `scripts/export-remaining-weapons.mjs` |
| `??` | `scripts/export-saloon-drinks.mjs` |
| `??` | `scripts/export-weapons-and-ammo.mjs` |
| `??` | `scripts/fence-clearance-spans.mjs` |
| `??` | `scripts/fence-clearance-spans.test.mjs` |
| `??` | `scripts/gameplay-terrain.mjs` |
| `??` | `scripts/gameplay-terrain.test.mjs` |
| `??` | `scripts/gate-access.mjs` |
| `??` | `scripts/gate-access.test.mjs` |
| `??` | `scripts/generate-single-model.mjs` |
| `??` | `scripts/generate-weapon-assets.mjs` |
| `??` | `scripts/inspect-access-support.mjs` |
| `??` | `scripts/inspect-buddha-statue.mjs` |
| `??` | `scripts/inspect-tripo-share.mjs` |
| `??` | `scripts/intake-minigame-courses.py` |
| `??` | `scripts/lib/linear-tool.mjs` |
| `??` | `scripts/lib/room-visit-driver.mjs` |
| `??` | `scripts/lib/stable-map-preview.mjs` |
| `??` | `scripts/lib/wasd-input-driver.mjs` |
| `??` | `scripts/linear-inspect-issue.mjs` |
| `??` | `scripts/linear-status.mjs` |
| `??` | `scripts/linear-sync.mjs` |
| `??` | `scripts/post-s2-update.mjs` |
| `??` | `scripts/post-s3-update.mjs` |
| `??` | `scripts/prepare-bank-teller.mjs` |
| `??` | `scripts/prepare-cinema-appearance.mjs` |
| `??` | `scripts/prepare-gemini-map-games.mjs` |
| `??` | `scripts/prepare-gemini-minigames.mjs` |
| `??` | `scripts/prepare-gemini-minigames.test.mjs` |
| `??` | `scripts/prepare-map-geometry-repairs.mjs` |
| `??` | `scripts/prepare-minigame-terrain-support.mjs` |
| `??` | `scripts/prepare-npc-models.mjs` |
| `??` | `scripts/prepare-npc-poses.mjs` |
| `??` | `scripts/prepare-saloon-shelf-props.mjs` |
| `??` | `scripts/prepare-tripo-runtime.mjs` |
| `??` | `scripts/queue-all-weapons-text3d.mjs` |
| `??` | `scripts/queue-saloon-drinks-text3d.mjs` |
| `??` | `scripts/render-drink-thumbs.mjs` |
| `??` | `scripts/render-gunsmith-weapon-previews.mjs` |
| `??` | `scripts/render-model-preview.mjs` |
| `??` | `scripts/render-saloon-drinks.py` |
| `??` | `scripts/repair-auction-interior-furniture.mjs` |
| `??` | `scripts/repair-chapel-fixtures.mjs` |
| `??` | `scripts/repair-grounded-access.mjs` |
| `??` | `scripts/repair-house-frontage-road.mjs` |
| `??` | `scripts/repair-interior-materials.mjs` |
| `??` | `scripts/repair-level-access.mjs` |
| `??` | `scripts/repair-loft-storage.mjs` |
| `??` | `scripts/repair-residential-furniture.mjs` |
| `??` | `scripts/repair-road-endpoint-fades.mjs` |
| `??` | `scripts/repair-second-saloon-photo.mjs` |
| `??` | `scripts/road-endpoint-fades.mjs` |
| `??` | `scripts/road-endpoint-fades.test.mjs` |
| `??` | `scripts/source-gate-assemblies.mjs` |
| `??` | `scripts/source-gate-assemblies.test.mjs` |
| `??` | `scripts/source-prop-placement.mjs` |
| `??` | `scripts/source-prop-placement.test.mjs` |
| `??` | `scripts/sync-h4r134-done.mjs` |
| `??` | `scripts/sync-h4r135-done.mjs` |
| `??` | `scripts/sync-h4r65-done.mjs` |
| `??` | `scripts/sync-h4r73-done.mjs` |
| `??` | `scripts/sync-h4r75-done.mjs` |
| `??` | `scripts/sync-h4r79-done.mjs` |
| `??` | `scripts/sync-h4r82-done.mjs` |
| `??` | `scripts/sync-s1-done.mjs` |
| `??` | `scripts/templates/gemini-golf-map.js` |
| `??` | `scripts/templates/gemini-kart-map.js` |
| `??` | `scripts/test-source-boundary.mjs` |
| `??` | `scripts/test-tripo-v3.mjs` |
| `??` | `scripts/wait-and-export-german-mazda.mjs` |
| `??` | `scripts/wait-and-export-mazda323f.mjs` |
| `??` | `supabase/.temp/cli-latest` |
| `??` | `tmp-grep.txt` |
| `??` | `tmp-lines.txt` |
| `??` | `tools/asset_filter.py` |
| `??` | `tools/audit_valentine_boundary.py` |
| `??` | `tools/audit_valentine_interiors.py` |
| `??` | `tools/audit_valentine_map_symbols.py` |
| `??` | `tools/audit_valentine_world.py` |
| `??` | `tools/create-player-model-variants.py` |
| `??` | `tools/gltf-transform-cli/package-lock.json` |
| `??` | `tools/gltf-transform-cli/package.json` |
| `??` | `tools/measure_pilot_geometry.py` |
| `??` | `tools/parse_rdr3_binary.py` |
| `??` | `tools/prepare-player-model-folders.mjs` |
| `??` | `tools/process_ymap_assets.py` |
| `??` | `tools/rdo_pipeline/src/rdo_pipeline/boundary_registration.py` |
| `??` | `tools/rdo_pipeline/src/rdo_pipeline/interior_sources.py` |
| `??` | `tools/rdo_pipeline/src/rdo_pipeline/model_visibility.py` |
| `??` | `tools/rdo_pipeline/src/rdo_pipeline/source_scene.py` |
| `??` | `tools/rdo_pipeline/tests/test_boundary_registration.py` |
| `??` | `tools/rdo_pipeline/tests/test_interior_sources.py` |
| `??` | `tools/rdo_pipeline/tests/test_model_visibility.py` |
| `??` | `tools/rdo_pipeline/tests/test_source_scene.py` |
| `??` | `tools/references/CodeWalker/` |
| `??` | `tools/references/Sollumz/` |
| `??` | `tools/references/Sollumz_RDR/` |
| `??` | `tools/references/fivem/` |
| `??` | `tools/references/glTF-Transform/` |
| `??` | `tools/register_valentine_boundary.py` |
| `??` | `tools/schema-test-runtime/package-lock.json` |
| `??` | `tools/schema-test-runtime/package.json` |
| `??` | `tools/sync_textures_to_client.py` |
| `??` | `tools/test_player_model_variants.py` |
| `??` | `tools/validate_content_catalogs.py` |

## Clean checkout validation · 2026-11-13

- Selective commits now include `1c9fa3f1` (runtime dependencies), `ee441046` (building registry and definitions), and `ba76084e` (venue/interior runtime contracts), in addition to the earlier account/input commits listed above.
- Backup for the latest group: `D:\Projects\RDO-RPG-Backups\2026-11-13-h4r107-venue-interior-dependency-group`.
- A detached clean validation worktree at `D:\Projects\RDO-RPG-Backups\2026-11-13-h4r107-clean-validation` was advanced to `ba76084e`. `npx pnpm -r build` still fails in the clean client build. Remaining diagnostics include missing Hotel animation/audio helpers, vehicle/ground/start-point modules, Dynamite support, CameraGoal weight typing, runtime callback/API mismatches, and test loader signature mismatches. This is evidence that selective integration is incomplete; do not mark H4R-107 done.
- The source worktree has substantial unrelated/unverified mixed changes remaining. No broad staging, asset cleanup, or destructive worktree reset was performed.

### Fresh repeat after `ba76084e`

- Re-ran `npx pnpm -r build` in `D:\Projects\RDO-RPG-Backups\2026-11-13-h4r107-clean-validation` on 2026-11-13. Workspace packages and server build pass; client TypeScript fails before Vite.
- Missing imported modules are grouped in economy (`Dynamite`, `LocalGameDay`), interiors (`SaloonService`, `SmartMeshPose`, `DynamiteModel`, and hotel scene helpers), venues (`MazdaVehicleController`, `ShedRollerDoor`, `VehicleEscortService`, `HotelBedTimeline`, `HotelMoneyThrow`, `HotelNudityTint`, `HotelSceneAudio`, `HotelUndressProps`, `MazdaVehicleAudio`), world (`GroundedModel`), and player (`ValentineStartPoints`).
- Remaining contract errors include the older `CameraGoal` shape lacking `weight`, `ValentineRuntime` callback/API mismatches, `VenueActivities` arity mismatches, a missing `cemeteryReading` manifest property, and `ModelAssetCache.test.ts` mocks that return `Group` instead of the current `ModelAsset` shape.
- This clean-checkout failure is separate from the active mixed source checkout, where the same workspace build passed. The missing-module list is a dependency map, not permission to create placeholders or infer provenance; integrate complete source groups with their contracts and tests, preserving existing local files.

### Clean verification at `998f4578` and held server group

- The selective client/runtime integration was advanced through `998f4578` (`integrate chat contracts and map metadata`). In the detached clean validation checkout, `npx pnpm -r build` succeeds and the client suite passes 758/758 tests across 142 files. This supersedes the earlier clean-build failures above for the current integrated HEAD.
- The active checkout still has extensive mixed changes. `git status --porcelain -uall` currently reports 701 paths; AGENTS.md, local assets, scripts, tools, docs, data, and the Tripo key are preserved as found. No origin claim is made for remaining uncommitted files.
- Ran the held server room tests with Node's test runner (`node --import tsx --test --test-force-exit ...`): 25/26 pass. `HorseRaceRoom.test.ts` fails at line 125 because `gates[0]` is undefined in its final-time test. The suite otherwise covers chat moderation, private sessions, reconnection, social-hub capability matrix, and two-client behavior. `--test-force-exit` is needed because room simulation timers keep the process alive.
- Server room registration/service changes and the related untracked tests remain held from integration. The package has no declared test script; despite using the available Node test runner, one existing test is red and per-file origin/target decisions for this mixed group are not established. No service/start-script changes or assets were modified in this validation step. H4R-107 remains In Progress until remaining groups are origin/target-classified and their intended tests/build gates pass.

### Checkout refresh at `998f4578` (2026-11-13 19:xx UTC)

- `git status --porcelain=v1 -uall` reports 702 changed/untracked paths. The earlier section's 701-path count is retained as its historical snapshot; the exact current path list is below.
- The per-file status list records only Git state, not authorship or intended destination. Existing local assets and user-edited files remain untouched.

| Status | Current path |
| --- | --- |
| ` M` | `AGENTS.md` |
| ` M` | `README.md` |
| ` M` | `Start-Valentine-Karte-2026-10-24.cmd` |
| ` M` | `apps/server/src/index.ts` |
| ` M` | `apps/server/src/rooms/SourceBoundaryRoom.ts` |
| ` M` | `apps/server/src/rooms/WorldRoom.ts` |
| ` M` | `data/reference/valentine/environment-dressing.json` |
| ` M` | `data/reference/valentine/material-substitutions.json` |
| ` M` | `data/reference/valentine/north-environment.json` |
| ` M` | `data/runtime/valentine/pois.json` |
| ` M` | `docs/issue-tracking/H4R-107-worktree-inventory-2026-11-13.md` |
| ` M` | `docs/planning/Codex-Headless-Map-2026-10-23.md` |
| ` M` | `docs/planning/Valentine-Gesamtfertigstellung-2026-10-24.md` |
| ` M` | `docs/runbooks/valentine-map-start.md` |
| ` M` | `docs/specifications/custom-artwork-spec.md` |
| ` M` | `package.json` |
| ` M` | `packages/world-contracts/schema/world-manifest.schema.json` |
| ` M` | `scripts/authored-foliage.mjs` |
| ` M` | `scripts/authored-landscape.test.mjs` |
| ` M` | `scripts/authored-world-decorations.mjs` |
| ` M` | `scripts/authored-world-decorations.test.mjs` |
| ` M` | `scripts/e2e-check.mjs` |
| ` M` | `scripts/e2e-connected-floors.mjs` |
| ` M` | `scripts/e2e-map-grand-tour.mjs` |
| ` M` | `scripts/e2e-map-survey.mjs` |
| ` M` | `scripts/e2e-packaged-map.mjs` |
| ` M` | `scripts/e2e-player-accounts.mjs` |
| ` M` | `scripts/e2e-route-check.mjs` |
| ` M` | `scripts/e2e-whole-map.mjs` |
| ` M` | `scripts/ingest-tripo-assets.mjs` |
| ` M` | `scripts/inspect-hotel-parts.mjs` |
| ` M` | `scripts/package-valentine-map.mjs` |
| ` M` | `scripts/prepare-authored-dressing.mjs` |
| ` M` | `scripts/prepare-livery-camp.mjs` |
| ` M` | `scripts/prepare-map-completion.mjs` |
| ` M` | `scripts/serve-valentine-map.mjs` |
| ` M` | `tools/convert_models_blender.py` |
| ` M` | `tools/rdo_pipeline/src/rdo_pipeline/cli.py` |
| ` M` | `tools/rdo_pipeline/src/rdo_pipeline/drawable_materials.py` |
| ` M` | `tools/rdo_pipeline/src/rdo_pipeline/inventory.py` |
| ` M` | `tools/rdo_pipeline/src/rdo_pipeline/placement_recovery.py` |
| ` M` | `tools/rdo_pipeline/src/rdo_pipeline/terrain_coverage.py` |
| ` M` | `tools/rdo_pipeline/src/rdo_pipeline/world_state.py` |
| ` M` | `tools/rdo_pipeline/tests/test_drawable_materials.py` |
| ` M` | `tools/rdo_pipeline/tests/test_inventory.py` |
| ` M` | `tools/rdo_pipeline/tests/test_placement_recovery.py` |
| ` M` | `tools/rdo_pipeline/tests/test_terrain_coverage.py` |
| `??` | `.agent/skills/gameplay-mechanics-economy-loop/SKILL.md` |
| `??` | `.agent/skills/spatial-collision-bvh-traversal/SKILL.md` |
| `??` | `.agent/skills/threejs-25d-tilemap-rendering/SKILL.md` |
| `??` | `.agent/skills/webgl-performance-memory-optimization/SKILL.md` |
| `??` | `.agents/skills/gameplay-mechanics-economy-loop/SKILL.md` |
| `??` | `.agents/skills/spatial-collision-bvh-traversal/SKILL.md` |
| `??` | `.agents/skills/threejs-25d-tilemap-rendering/SKILL.md` |
| `??` | `.agents/skills/webgl-performance-memory-optimization/SKILL.md` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.browser-check.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.delivery.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.finalize-summary.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.finalize.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.html` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-access.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.browser-check.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.delivery.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.finalize-summary.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.finalize.json` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.html` |
| `??` | `.archify/architecture-player-accounts-20261018-213000/account-state.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/candidate.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.browser-check.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.delivery.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.finalize-summary.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.finalize.json` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/rdo-rpg-architecture.html` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.1440x900.dark.png` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.1440x900.light.png` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.2048x1320.dark.png` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.2048x1320.light.png` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.html` |
| `??` | `.archify/architecture-rdo-rpg-20261017-000000/visual-check/rdo-rpg-architecture.visual-check.json` |
| `??` | `.archify/architecture-valentine-renderstatus-20261017-031127/build-diagram.py` |
| `??` | `.archify/architecture-valentine-renderstatus-20261017-031127/linear-status.json` |
| `??` | `.github/copilot-instructions.md` |
| `??` | `.github/skills/gameplay-mechanics-economy-loop.md` |
| `??` | `.github/skills/spatial-collision-bvh-traversal.md` |
| `??` | `.github/skills/threejs-25d-tilemap-rendering.md` |
| `??` | `.github/skills/webgl-performance-memory-optimization.md` |
| `??` | `.stitch/designs/menu-review-361503569235164707.html` |
| `??` | `.stitch/designs/menu-review-361503569235164707.png` |
| `??` | `.stitch/designs/player-account.html` |
| `??` | `.stitch/designs/player-account.png` |
| `??` | `.stitch/designs/recovered/about-content.html` |
| `??` | `.stitch/designs/recovered/about.html` |
| `??` | `.stitch/designs/recovered/character.html` |
| `??` | `.stitch/designs/recovered/login.html` |
| `??` | `.stitch/designs/recovered/play.html` |
| `??` | `.stitch/designs/recovered/register.html` |
| `??` | `.stitch/designs/recovered/settings-content.html` |
| `??` | `.stitch/designs/recovered/settings.html` |
| `??` | `.stitch/designs/recovered/status-content.html` |
| `??` | `.stitch/designs/recovered/status.html` |
| `??` | `.superpowers/bank-measure.mjs` |
| `??` | `.superpowers/brainstorm/.gitignore` |
| `??` | `.superpowers/darts-20261028.err` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/approach-saloon.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/approach-saloon.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/idle.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/idle.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/accelerated/report.json` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/approach-saloon.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/approach-saloon.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/idle.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/idle.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/before/report.json` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/approach-saloon.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/approach-saloon.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/idle.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/idle.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/final/report.json` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/profile.mjs` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/approach-saloon.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/approach-saloon.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/idle.cpuprofile` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/idle.png` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/release/report.json` |
| `??` | `.superpowers/diagnostics/feedback-2026-10-18/stitch-source-current.html` |
| `??` | `.superpowers/gemini-minigames.err` |
| `??` | `.superpowers/race-preview-20261027.err` |
| `??` | `.tripo_key` |
| `??` | `Start-Valentine-Karte.cmd` |
| `??` | `apps/client/drink-thumb.html` |
| `??` | `apps/client/e2e-scene.png` |
| `??` | `apps/client/minigame-grafikbestand-20261027.html` |
| `??` | `apps/client/public/assets/ammo/ammo_arrows.png` |
| `??` | `apps/client/public/assets/ammo/ammo_pistol.png` |
| `??` | `apps/client/public/assets/ammo/ammo_repeater.png` |
| `??` | `apps/client/public/assets/ammo/ammo_revolver.png` |
| `??` | `apps/client/public/assets/ammo/ammo_shotgun.png` |
| `??` | `apps/client/public/assets/ammo/ammo_sniper.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a_var1.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a_var2.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a_var3.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b_var1.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b_var2.png` |
| `??` | `apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b_var3.png` |
| `??` | `apps/client/public/assets/consumables/dynamite.png` |
| `??` | `apps/client/public/assets/drinks/bartender_safety_gear.png` |
| `??` | `apps/client/public/assets/drinks/bottle_absinth.png` |
| `??` | `apps/client/public/assets/drinks/bottle_heineken.png` |
| `??` | `apps/client/public/assets/drinks/bottle_jack_daniels.png` |
| `??` | `apps/client/public/assets/drinks/bottle_jaegermeister.png` |
| `??` | `apps/client/public/assets/drinks/bottle_jim_beam.png` |
| `??` | `apps/client/public/assets/drinks/bottle_luebzer.png` |
| `??` | `apps/client/public/assets/drinks/bottle_mezcal.png` |
| `??` | `apps/client/public/assets/drinks/bottle_paulaner.png` |
| `??` | `apps/client/public/assets/drinks/bottle_schnaps.png` |
| `??` | `apps/client/public/assets/drinks/bottle_wikueler.png` |
| `??` | `apps/client/public/assets/drinks/canister_bleach.png` |
| `??` | `apps/client/public/assets/drinks/glass_absinth_flame.png` |
| `??` | `apps/client/public/assets/drinks/glass_shot_kurze.png` |
| `??` | `apps/client/public/assets/drinks/glass_whiskey_tumbler.png` |
| `??` | `apps/client/public/assets/vehicles/mazda_323_faded_red.glb` |
| `??` | `apps/client/public/assets/vehicles/mazda_323_faded_red.png` |
| `??` | `apps/client/public/assets/weapons/carcano_rifle.png` |
| `??` | `apps/client/public/assets/weapons/cattleman_revolver.png` |
| `??` | `apps/client/public/assets/weapons/cattleman_revolver_var1.png` |
| `??` | `apps/client/public/assets/weapons/cattleman_revolver_var2.png` |
| `??` | `apps/client/public/assets/weapons/cattleman_revolver_var3.png` |
| `??` | `apps/client/public/assets/weapons/hunting_bow.png` |
| `??` | `apps/client/public/assets/weapons/navy_revolver.png` |
| `??` | `apps/client/public/assets/weapons/navy_revolver_var1.png` |
| `??` | `apps/client/public/assets/weapons/navy_revolver_var2.png` |
| `??` | `apps/client/public/assets/weapons/navy_revolver_var3.png` |
| `??` | `apps/client/public/assets/weapons/repeater_rifle.png` |
| `??` | `apps/client/public/assets/weapons/semi_auto_pistol.png` |
| `??` | `apps/client/public/assets/weapons/semi_auto_pistol_var1.png` |
| `??` | `apps/client/public/assets/weapons/semi_auto_pistol_var2.png` |
| `??` | `apps/client/public/assets/weapons/semi_auto_pistol_var3.png` |
| `??` | `apps/client/public/assets/weapons/shotgun.png` |
| `??` | `apps/client/public/assets/weapons/sniper_rifle.png` |
| `??` | `apps/client/public/frontier/outlaw-portrait.png` |
| `??` | `apps/client/public/frontier/provenance.json` |
| `??` | `apps/client/public/frontier/saloon-backdrop.jpg` |
| `??` | `apps/client/public/minigames/gemini/archery.html` |
| `??` | `apps/client/public/minigames/gemini/blackjack.html` |
| `??` | `apps/client/public/minigames/gemini/boxing.html` |
| `??` | `apps/client/public/minigames/gemini/duel.html` |
| `??` | `apps/client/public/minigames/gemini/golf.html` |
| `??` | `apps/client/public/minigames/gemini/kart.html` |
| `??` | `apps/client/public/minigames/gemini/terrain-support.json` |
| `??` | `apps/client/public/minigames/gemini/uno.html` |
| `??` | `apps/client/public/minigames/gemini/valentine-map-bridge.js` |
| `??` | `apps/client/public/minigames/gemini/vendor/dependencies.json` |
| `??` | `apps/client/public/minigames/gemini/vendor/fontawesome-6.4.0.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-archery.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-blackjack.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-boxing.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-duel.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-golf.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-kart.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/fonts-uno.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/tailwind-uno.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/tailwind.css` |
| `??` | `apps/client/public/minigames/gemini/vendor/three-r128.min.js` |
| `??` | `apps/server/src/rooms/ChatModeration.test.ts` |
| `??` | `apps/server/src/rooms/HorseRaceRoom.test.ts` |
| `??` | `apps/server/src/rooms/HorseRaceRoom.ts` |
| `??` | `apps/server/src/rooms/PrivateSession.test.ts` |
| `??` | `apps/server/src/rooms/PrivateSessionRoom.ts` |
| `??` | `apps/server/src/rooms/Reconnection.test.ts` |
| `??` | `apps/server/src/rooms/SocialHubCapabilityMatrix.test.ts` |
| `??` | `apps/server/src/rooms/TwoClientFoundation.test.ts` |
| `??` | `batch_rig_animals.py` |
| `??` | `batch_rig_animals_report.json` |
| `??` | `batch_rig_report.json` |
| `??` | `batch_rig_threejs.py` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Harlequin Frau/chrome_FKHjDCj9L9.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Harlequin Frau/chrome_elhBsaR5dV.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Harlequin Frau/chrome_w2uvIwzliN.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Harlequin Frau/tripo-t-pose-front-2026-11-12.webp"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Hotel Lobby Dame/chrome_f1NqpVqXNr.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Hotel Lobby Dame/tripo-t-pose-front-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Hotel Lobby Dame/tripo-t-pose-front-v2-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Krankenschwester/chrome_6Tq1zndCYR.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Krankenschwester/chrome_YAdeSfYMJr.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Krankenschwester/chrome_d78o3T4bEZ.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Krankenschwester/tripo-t-pose-front-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Polizistin/chrome_B8Byz8NWMB.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Polizistin/tripo-t-pose-front-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Polizistin/tripo-t-pose-front-v2-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Statistin/chrome_W9NOgt2WTM.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Statistin/chrome_YjNkR7mv9P.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Statistin/chrome_ex4Gygbc6C.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Statistin/tripo-t-pose-front-2026-11-12.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Bend_Over_20261112_80dbe4d6/Meshy_AI_Animation_Male_Bend_Over_Pick_Up_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Flirty_Strut_20261112_6e44ce2f/Meshy_AI_Animation_Flirty_Strut_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Rigged_20261112_animate_6fa66319/Meshy_AI_Animation_Flirty_Strut_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Rigged_20261112_animate_6fa66319/Meshy_AI_Animation_Male_Bend_Over_Pick_Up_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Rigged_20261112_animate_6fa66319/Meshy_AI_Animation_Running_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Rigged_20261112_animate_6fa66319/Meshy_AI_Animation_Walking_withSkin.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/Meshy_AI_Prisoner_Woman_Model_20261112_image-to-3d-texture_00ded8e7/Meshy_AI_model.glb"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/chrome_LyiTeqxO8R.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/chrome_oUwtSKLeW0.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 1/chrome_u9xCGhwoER.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 2/chrome_eNUeo9fLHr.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 2/chrome_il6EJDTOcc.png"` |
| `??` | `"data/reference/3D modelle/Foto vorbereitung/Verbrecher Dame 2/chrome_wZ1NTTq65j.png"` |
| `??` | `"data/reference/3D modelle/New gens/Hot Nurse.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Hotel Lobby woman v1.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Hotel Lobby woman v2.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Police Woman black cloth.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Anime Girl 1.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Leather Fashion Girl - Meshy Rigged & Animated.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Leather Fashion Girl - Meshy Running.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Leather Fashion Girl - Meshy Walking.glb"` |
| `??` | `"data/reference/3D modelle/New gens/Running Leather Fashion Girl.glb"` |
| `??` | `"data/reference/3D modelle/smart-mesh/Bar keeperin.glb"` |
| `??` | `"data/reference/3D modelle/smart-mesh/Hotel Besucherin.glb"` |
| `??` | `"data/reference/3D modelle/smart-mesh/police woman.glb"` |
| `??` | `data/reference/player-models/sources.json` |
| `??` | `data/reference/valentine/auction-gate-source.json` |
| `??` | `data/reference/valentine/map-geometry-repairs.json` |
| `??` | `data/reference/valentine/map-symbol-review.json` |
| `??` | `data/reference/valentine/source-model-visibility.json` |
| `??` | `data/reference/valentine/source-prop-adaptations.json` |
| `??` | `docs/Linear-Pending.md` |
| `??` | `docs/SYSTEM-PROMPT-GAMEDEV.md` |
| `??` | `docs/Valentine-App-Planung-2026-10-17.md` |
| `??` | `docs/Valentine-Benoetigte-Zuarbeit-2026-10-17.md` |
| `??` | `docs/Valentine-Nebenaufgaben-2026-10-17.md` |
| `??` | `docs/Valentine-Terrain-Batch06-2026-10-17.json` |
| `??` | `docs/Valentine-Terrain-Batch06-2026-10-17.md` |
| `??` | `docs/Valentine-Terrain-Batch07-2026-10-17.json` |
| `??` | `docs/Valentine-Terrain-Batch07-2026-10-17.md` |
| `??` | `docs/Valentine-Terrain-Batch08-2026-10-17.json` |
| `??` | `docs/Valentine-Terrain-Batch08-2026-10-17.md` |
| `??` | `docs/planning/App-Architecture-2026-10-17.md` |
| `??` | `docs/planning/App-Concept-Validation-2026-10-17.md` |
| `??` | `docs/planning/App-Screens-2026-10-17.md` |
| `??` | `docs/planning/App-Settings-2026-10-17.md` |
| `??` | `docs/planning/Feedback-Auswertung-2026-10-18.md` |
| `??` | `docs/planning/Frontier-Shell-Validation-2026-10-17.md` |
| `??` | `docs/planning/Gemini-Minigame-Integration-2026-10-28.md` |
| `??` | `docs/planning/Input-Guards-Audit-2026-10-17.md` |
| `??` | `docs/planning/Input-Guards-Audit-Followup-2026-10-31.md` |
| `??` | `docs/planning/Interior-Sources-2026-10-18.md` |
| `??` | `docs/planning/Investigation-P1-P8-2026-10-18.md` |
| `??` | `docs/planning/Media-Feasibility-2026-10-17.md` |
| `??` | `docs/planning/Media-Provider-Update-2026-10-17.md` |
| `??` | `docs/planning/Minigames-Spezifikation-Valentine.md` |
| `??` | `docs/planning/Musik-Anbieter-Test-2026-10-19.md` |
| `??` | `docs/planning/Nachtarbeit-Spielbarkeit-2026-10-18.md` |
| `??` | `docs/planning/Occlusion-Isolation-Validation-2026-10-18.md` |
| `??` | `docs/planning/Performance-Proximity-Validation-2026-10-18.md` |
| `??` | `docs/planning/Porch-Interior-Revision-2026-10-18.md` |
| `??` | `docs/planning/Recovery-Menu-Validation-2026-10-18.md` |
| `??` | `docs/planning/Saloon-Originalassets-2026-10-18.md` |
| `??` | `docs/planning/Stitch-Visual-Followup-2026-10-19.md` |
| `??` | `docs/planning/Valentine-Activities-2026-10-17.md` |
| `??` | `docs/planning/Valentine-Avatar-Spielorte-2026-10-29.md` |
| `??` | `docs/planning/Valentine-Browsermarkierungen-2026-10-28.md` |
| `??` | `docs/planning/Valentine-Geometrie-Gesamtabgleich-2026-10-27.md` |
| `??` | `docs/planning/Valentine-Hotel-Dressing-Freigabe-2026-10-21.md` |
| `??` | `docs/planning/Valentine-Innenraum-Bestand-2026-10-18.md` |
| `??` | `docs/planning/Valentine-Level-Design-2026-10-27.md` |
| `??` | `docs/planning/Valentine-Livefeedback-2026-11-08.md` |
| `??` | `docs/planning/Valentine-Livery-Browserfeedback-2026-10-27.md` |
| `??` | `docs/planning/Valentine-Milestone-Roadmap-2026-10-17.md` |
| `??` | `docs/planning/Valentine-Spielbarkeit-Kamera-2026-10-29.md` |
| `??` | `docs/planning/Venue-Interaktionen-2026-10-19.md` |
| `??` | `docs/planning/Zuarbeit-Saloon-Bank-2026-10-19.md` |
| `??` | `docs/planning/evidence/feedback-intake-2026-10-18.json` |
| `??` | `docs/planning/evidence/frontier-shell-2026-10-17.json` |
| `??` | `docs/planning/evidence/input-guards-2026-10-17.json` |
| `??` | `docs/planning/evidence/interior-sources-2026-10-18.json` |
| `??` | `docs/planning/evidence/investigation-p1-p8-2026-10-18.json` |
| `??` | `docs/planning/evidence/linear-roadmap-2026-10-17.json` |
| `??` | `docs/planning/evidence/linear-roadmap-final-2026-10-17.json` |
| `??` | `docs/planning/evidence/occlusion-isolation-2026-10-18.json` |
| `??` | `docs/planning/evidence/openiv-l09-hd-catalog-2026-10-17.json` |
| `??` | `docs/planning/evidence/openiv-visible-names-2026-10-17.json` |
| `??` | `docs/planning/evidence/performance-proximity-2026-10-18.json` |
| `??` | `docs/planning/evidence/recovery-menu-2026-10-18.json` |
| `??` | `docs/planning/evidence/stitch-inventory-2026-10-17.json` |
| `??` | `docs/runbooks/player-models.md` |
| `??` | `docs/runbooks/valentine-issue-remediation.md` |
| `??` | `docs/specifications/tripo-asset-generation-catalog.md` |
| `??` | `docs/superpowers/plans/2026-10-17-app-concept.md` |
| `??` | `docs/superpowers/plans/2026-10-17-input-guards.md` |
| `??` | `docs/superpowers/plans/2026-10-17-terrain-stitch-followup.md` |
| `??` | `docs/superpowers/plans/2026-10-17-valentine-boundary.md` |
| `??` | `docs/superpowers/plans/2026-10-17-valentine-issue-remediation.md` |
| `??` | `docs/superpowers/plans/2026-10-18-minigame-registry.md` |
| `??` | `docs/superpowers/plans/2026-10-18-night-playability.md` |
| `??` | `docs/superpowers/plans/2026-10-18-occlusion-isolation.md` |
| `??` | `docs/superpowers/plans/2026-10-18-raycast-proximity.md` |
| `??` | `docs/superpowers/plans/2026-10-18-recovery-menu.md` |
| `??` | `docs/superpowers/plans/2026-10-19-valentine-area-expansion.md` |
| `??` | `docs/superpowers/plans/2026-10-19-venue-interactions.md` |
| `??` | `docs/superpowers/plans/2026-10-27-horse-race-visual-action.md` |
| `??` | `docs/superpowers/plans/2026-10-27-valentine-kart-snes.md` |
| `??` | `model_walker_preview.html` |
| `??` | `scratch/3d_generation_submitted.png` |
| `??` | `scratch/3d_model_generation_started.png` |
| `??` | `scratch/after_click_3d_gen.png` |
| `??` | `scratch/after_click_thumb.png` |
| `??` | `scratch/after_click_white_circle.png` |
| `??` | `scratch/after_explicit_click.png` |
| `??` | `scratch/after_force_click.png` |
| `??` | `scratch/after_navy_revolver_gen.png` |
| `??` | `scratch/after_uploading_ref_image.png` |
| `??` | `scratch/check_active_tab.mjs` |
| `??` | `scratch/check_after_click.mjs` |
| `??` | `scratch/check_export_btn.mjs` |
| `??` | `scratch/check_image_gen_progress.mjs` |
| `??` | `scratch/check_mazda_progress.mjs` |
| `??` | `scratch/check_page.mjs` |
| `??` | `scratch/check_ready_for_texture.mjs` |
| `??` | `scratch/check_rhd_images.mjs` |
| `??` | `scratch/check_viewport.mjs` |
| `??` | `scratch/check_weapons_gen_status.mjs` |
| `??` | `scratch/click_gen_explicit.mjs` |
| `??` | `scratch/click_generate_3d.mjs` |
| `??` | `scratch/click_textur_tool.mjs` |
| `??` | `scratch/click_texture_thumb.mjs` |
| `??` | `scratch/comment_linear_mazda.mjs` |
| `??` | `scratch/create-mazda-issue.mjs` |
| `??` | `scratch/create-sheriff-cells-issue.mjs` |
| `??` | `scratch/create_saloon_drinks_issue.mjs` |
| `??` | `scratch/current_tripo_view.png` |
| `??` | `scratch/current_user_active_page.png` |
| `??` | `scratch/dev-client.log.err` |
| `??` | `scratch/direct_model_gen.mjs` |
| `??` | `scratch/download_base_glb.mjs` |
| `??` | `scratch/download_candidates.mjs` |
| `??` | `scratch/download_generated_image.mjs` |
| `??` | `scratch/export_chewing_tobacco.mjs` |
| `??` | `scratch/export_dialog_view.png` |
| `??` | `scratch/export_remaining_models.mjs` |
| `??` | `scratch/find_and_click_gen.mjs` |
| `??` | `scratch/find_bottom_center_elements.mjs` |
| `??` | `scratch/find_pencil_tab.mjs` |
| `??` | `scratch/force_click_gen.mjs` |
| `??` | `scratch/generate_mazda_model.mjs` |
| `??` | `scratch/generate_mazda_with_interior.mjs` |
| `??` | `scratch/generate_rhd_weathered_mazda.mjs` |
| `??` | `scratch/german_lhd_3d_started.png` |
| `??` | `scratch/german_lhd_model_generating.png` |
| `??` | `scratch/german_lhd_uploaded_preview.png` |
| `??` | `scratch/get-milestones.mjs` |
| `??` | `scratch/go_to_model_and_upload.mjs` |
| `??` | `scratch/h4r142-acceptance.mjs` |
| `??` | `scratch/h4r142-browser.mjs` |
| `??` | `scratch/h4r142-visibility.mjs` |
| `??` | `scratch/h4r143-mosaic.mjs` |
| `??` | `scratch/h4r144-bed-qa.mjs` |
| `??` | `scratch/image_gen_status.png` |
| `??` | `scratch/image_gen_submitted.png` |
| `??` | `scratch/inspect-glb.py` |
| `??` | `scratch/inspect-tripo-mazda.mjs` |
| `??` | `scratch/inspect_active_drawer.mjs` |
| `??` | `scratch/inspect_all_drawer_models.mjs` |
| `??` | `scratch/inspect_all_ready_models.mjs` |
| `??` | `scratch/inspect_and_export_all_batch.mjs` |
| `??` | `scratch/inspect_bottom_bar.mjs` |
| `??` | `scratch/inspect_current_segmentation_btns.mjs` |
| `??` | `scratch/inspect_far_sidebar.mjs` |
| `??` | `scratch/inspect_gallery_cards.mjs` |
| `??` | `scratch/inspect_generate_page.mjs` |
| `??` | `scratch/inspect_glb.mjs` |
| `??` | `scratch/inspect_image_gen_panel.mjs` |
| `??` | `scratch/inspect_shading_circles.mjs` |
| `??` | `scratch/inspect_text_mode.mjs` |
| `??` | `scratch/inspect_textur_and_shading.mjs` |
| `??` | `scratch/inspect_textur_click.mjs` |
| `??` | `scratch/inspect_texture_panel.mjs` |
| `??` | `scratch/inspect_texture_tab0.mjs` |
| `??` | `scratch/inspect_texture_tab2.mjs` |
| `??` | `scratch/inspect_tripo_bild.mjs` |
| `??` | `scratch/inspect_tripo_car_assets.mjs` |
| `??` | `scratch/inspect_tripo_car_ui.mjs` |
| `??` | `scratch/inspect_tripo_switches.mjs` |
| `??` | `scratch/inspect_tripo_tabs.mjs` |
| `??` | `scratch/inspect_tripo_tasks.mjs` |
| `??` | `scratch/linear_update_comments.mjs` |
| `??` | `scratch/mazda_323f_base_interior.glb` |
| `??` | `scratch/mazda_323f_german_heavily_weathered.png` |
| `??` | `scratch/mazda_323f_rhd_heavily_weathered.png` |
| `??` | `scratch/mazda_generation_started.png` |
| `??` | `scratch/mazda_interior_generation_started.png` |
| `??` | `scratch/mazda_monitor_current.png` |
| `??` | `scratch/mazda_progress.png` |
| `??` | `scratch/mazda_weathered_0.png` |
| `??` | `scratch/mazda_weathered_1.png` |
| `??` | `scratch/mazda_weathered_generated.png` |
| `??` | `scratch/model_gen_in_progress.png` |
| `??` | `scratch/model_tab_with_weathered_car.png` |
| `??` | `scratch/model_workspace_after_upload.png` |
| `??` | `scratch/model_workspace_uploaded.png` |
| `??` | `scratch/monitor_part_generation.mjs` |
| `??` | `scratch/post_linear_comment.mjs` |
| `??` | `scratch/post_linear_comments.mjs` |
| `??` | `scratch/prepare-prisoners.mjs` |
| `??` | `scratch/prepare_german_weathered_mazda.py` |
| `??` | `scratch/probe-animals.py` |
| `??` | `scratch/queue_missing_drinks.mjs` |
| `??` | `scratch/queue_missing_two.mjs` |
| `??` | `scratch/queued_drinks.json` |
| `??` | `scratch/rhd_3d_generation_started.png` |
| `??` | `scratch/rhd_mazda_0.png` |
| `??` | `scratch/rhd_mazda_1.png` |
| `??` | `scratch/rhd_mazda_2.png` |
| `??` | `scratch/rhd_mazda_3.png` |
| `??` | `scratch/rhd_uploaded_to_model_workspace.png` |
| `??` | `scratch/rhd_weathered_gen_submitted.png` |
| `??` | `scratch/run_actual_german_model.mjs` |
| `??` | `scratch/run_image_to_3d_final.mjs` |
| `??` | `scratch/run_segmentation.mjs` |
| `??` | `scratch/run_texture_generation.mjs` |
| `??` | `scratch/segmentation_current_view.png` |
| `??` | `scratch/segmentation_in_action.png` |
| `??` | `scratch/segmentation_ready.png` |
| `??` | `scratch/segmentation_running.png` |
| `??` | `scratch/serve-preview.mjs` |
| `??` | `scratch/set_mazda_done.mjs` |
| `??` | `scratch/submit_weathered_image_gen.mjs` |
| `??` | `scratch/test_add_image_tab.mjs` |
| `??` | `scratch/test_click_pen.mjs` |
| `??` | `scratch/test_export_click.mjs` |
| `??` | `scratch/test_export_one.mjs` |
| `??` | `scratch/test_second_gen.mjs` |
| `??` | `scratch/test_shading_mode.mjs` |
| `??` | `scratch/test_start_text_gen.mjs` |
| `??` | `scratch/test_tripo_image_upload.mjs` |
| `??` | `scratch/text_mode_open.png` |
| `??` | `scratch/textur_ready_to_gen.png` |
| `??` | `scratch/textur_tab0_view.png` |
| `??` | `scratch/textur_tab2_view.png` |
| `??` | `scratch/textur_workspace_view.png` |
| `??` | `scratch/texture_gen_submitted.png` |
| `??` | `scratch/textured_mazda_completed.png` |
| `??` | `scratch/trigger_rhd_3d_generation.mjs` |
| `??` | `scratch/trigger_segmentation_start.mjs` |
| `??` | `scratch/tripo_add_image_view.png` |
| `??` | `scratch/tripo_assets_page.png` |
| `??` | `scratch/tripo_current_state.png` |
| `??` | `scratch/tripo_full_view.png` |
| `??` | `scratch/tripo_workspace_generate.png` |
| `??` | `scratch/update_menu.mjs` |
| `??` | `scratch/update_obsidian_status.mjs` |
| `??` | `scratch/update_tripo_catalog.mjs` |
| `??` | `scratch/update_wettsaufen_test.cjs` |
| `??` | `scratch/upload_and_gen_3d_model.mjs` |
| `??` | `scratch/upload_rhd_weathered_to_tripo3d.mjs` |
| `??` | `scratch/verify-Male-elk-3d-model/posed.png` |
| `??` | `scratch/verify-Male-elk-3d-model/rest.png` |
| `??` | `scratch/verify-animal-pose.py` |
| `??` | `scratch/verify-anime-girl/posed.png` |
| `??` | `scratch/verify-anime-girl/rest.png` |
| `??` | `scratch/verify-domestic-cat-3d-model/posed.png` |
| `??` | `scratch/verify-domestic-cat-3d-model/rest.png` |
| `??` | `scratch/verify-elk2/posed.png` |
| `??` | `scratch/verify-elk2/rest.png` |
| `??` | `scratch/verify-hedgehog-3d-model/posed.png` |
| `??` | `scratch/verify-hedgehog-3d-model/rest.png` |
| `??` | `scratch/verify-hog2/posed.png` |
| `??` | `scratch/verify-hog2/rest.png` |
| `??` | `scratch/verify-hog3/posed.png` |
| `??` | `scratch/verify-hog3/rest.png` |
| `??` | `scratch/verify-horse/posed.png` |
| `??` | `scratch/verify-horse/rest.png` |
| `??` | `scratch/verify-knight/posed.png` |
| `??` | `scratch/verify-knight/rest.png` |
| `??` | `scratch/verify-rig-pose.py` |
| `??` | `scratch/viewport_details.png` |
| `??` | `scratch/wait_for_mazda.mjs` |
| `??` | `scratch/wait_for_segmented_model.mjs` |
| `??` | `scratch/wait_for_textured_mazda.mjs` |
| `??` | `scratch/weather_mazda_image.py` |
| `??` | `scripts/animate-npc-blender.py` |
| `??` | `scripts/attach-source-model-masks.py` |
| `??` | `scripts/audit-active-inputs.mjs` |
| `??` | `scripts/audit-auction-appearance.mjs` |
| `??` | `scripts/audit-auction-fixture-collision.mjs` |
| `??` | `scripts/audit-building-access.mjs` |
| `??` | `scripts/audit-chapel-fixture-collision.mjs` |
| `??` | `scripts/audit-level-clearance.mjs` |
| `??` | `scripts/audit-map-building-overlap.mjs` |
| `??` | `scripts/audit-map-geometry.mjs` |
| `??` | `scripts/audit-northern-walkability.mjs` |
| `??` | `scripts/audit-yard-fence-solidity.mjs` |
| `??` | `scripts/automate-tripo-studio.mjs` |
| `??` | `scripts/batch-generate-all-models.mjs` |
| `??` | `scripts/batch-generate-textures.mjs` |
| `??` | `scripts/bend-npc-arms-blender.py` |
| `??` | `scripts/build-gunsmith-npc.mjs` |
| `??` | `scripts/connect-playable-minigames.mjs` |
| `??` | `scripts/create-new-issues.mjs` |
| `??` | `scripts/e2e-activity-entries.mjs` |
| `??` | `scripts/e2e-app-concept.mjs` |
| `??` | `scripts/e2e-area-expansion.mjs` |
| `??` | `scripts/e2e-auction-shells.mjs` |
| `??` | `scripts/e2e-authored-dressing-candidate.mjs` |
| `??` | `scripts/e2e-bank-context.mjs` |
| `??` | `scripts/e2e-boundary-terrain-06.mjs` |
| `??` | `scripts/e2e-boundary-terrain-07.mjs` |
| `??` | `scripts/e2e-boundary-terrain-08.mjs` |
| `??` | `scripts/e2e-camera-access-feedback.mjs` |
| `??` | `scripts/e2e-chapel-fixtures.mjs` |
| `??` | `scripts/e2e-cinema-projection.mjs` |
| `??` | `scripts/e2e-context-interiors.mjs` |
| `??` | `scripts/e2e-doctor-shed-barn.mjs` |
| `??` | `scripts/e2e-escape-menu.mjs` |
| `??` | `scripts/e2e-fence-clearance.mjs` |
| `??` | `scripts/e2e-frontier-feedback.mjs` |
| `??` | `scripts/e2e-frontier-layout.mjs` |
| `??` | `scripts/e2e-frontier-shell.mjs` |
| `??` | `scripts/e2e-gate-visual.mjs` |
| `??` | `scripts/e2e-input-guards.mjs` |
| `??` | `scripts/e2e-interior-assets-lifecycle.mjs` |
| `??` | `scripts/e2e-livefeedback-distant-movement.mjs` |
| `??` | `scripts/e2e-livefeedback-saloon.mjs` |
| `??` | `scripts/e2e-livery-feedback.mjs` |
| `??` | `scripts/e2e-map-delivery.mjs` |
| `??` | `scripts/e2e-map-graded-roads.mjs` |
| `??` | `scripts/e2e-mazda-escort.mjs` |
| `??` | `scripts/e2e-minigame-map-support.mjs` |
| `??` | `scripts/e2e-model-selector.mjs` |
| `??` | `scripts/e2e-music-providers.mjs` |
| `??` | `scripts/e2e-night-playability.mjs` |
| `??` | `scripts/e2e-night-production.mjs` |
| `??` | `scripts/e2e-northern-house-lane.mjs` |
| `??` | `scripts/e2e-northern-props.mjs` |
| `??` | `scripts/e2e-northwest-yard.mjs` |
| `??` | `scripts/e2e-occlusion-isolation.mjs` |
| `??` | `scripts/e2e-porch-revision.mjs` |
| `??` | `scripts/e2e-proximity-occlusion.mjs` |
| `??` | `scripts/e2e-residential-room-routes.mjs` |
| `??` | `scripts/e2e-road-endpoint.mjs` |
| `??` | `scripts/e2e-road-recovery.mjs` |
| `??` | `scripts/e2e-room-materials.mjs` |
| `??` | `scripts/e2e-saloon-interior.mjs` |
| `??` | `scripts/e2e-second-saloon-photo.mjs` |
| `??` | `scripts/e2e-solo-start-points.mjs` |
| `??` | `scripts/e2e-stitch-style.mjs` |
| `??` | `scripts/e2e-terrain-gaps.mjs` |
| `??` | `scripts/e2e-town-model-masks.mjs` |
| `??` | `scripts/e2e-town-walk.mjs` |
| `??` | `scripts/e2e-valentine-boundary.mjs` |
| `??` | `scripts/e2e-valentine-issues.mjs` |
| `??` | `scripts/e2e-venue-interactions.mjs` |
| `??` | `scripts/e2e-visible-door-feedback.mjs` |
| `??` | `scripts/e2e-wasd-access.mjs` |
| `??` | `scripts/e2e-wasd-floors.mjs` |
| `??` | `scripts/e2e-yard-gates.mjs` |
| `??` | `scripts/export-mazda.mjs` |
| `??` | `scripts/export-remaining-weapons.mjs` |
| `??` | `scripts/export-saloon-drinks.mjs` |
| `??` | `scripts/export-weapons-and-ammo.mjs` |
| `??` | `scripts/fence-clearance-spans.mjs` |
| `??` | `scripts/fence-clearance-spans.test.mjs` |
| `??` | `scripts/gameplay-terrain.mjs` |
| `??` | `scripts/gameplay-terrain.test.mjs` |
| `??` | `scripts/gate-access.mjs` |
| `??` | `scripts/gate-access.test.mjs` |
| `??` | `scripts/generate-single-model.mjs` |
| `??` | `scripts/generate-weapon-assets.mjs` |
| `??` | `scripts/inspect-access-support.mjs` |
| `??` | `scripts/inspect-buddha-statue.mjs` |
| `??` | `scripts/inspect-tripo-share.mjs` |
| `??` | `scripts/intake-minigame-courses.py` |
| `??` | `scripts/lib/linear-tool.mjs` |
| `??` | `scripts/lib/room-visit-driver.mjs` |
| `??` | `scripts/lib/stable-map-preview.mjs` |
| `??` | `scripts/lib/wasd-input-driver.mjs` |
| `??` | `scripts/linear-inspect-issue.mjs` |
| `??` | `scripts/linear-status.mjs` |
| `??` | `scripts/linear-sync.mjs` |
| `??` | `scripts/post-s2-update.mjs` |
| `??` | `scripts/post-s3-update.mjs` |
| `??` | `scripts/prepare-bank-teller.mjs` |
| `??` | `scripts/prepare-cinema-appearance.mjs` |
| `??` | `scripts/prepare-gemini-map-games.mjs` |
| `??` | `scripts/prepare-gemini-minigames.mjs` |
| `??` | `scripts/prepare-gemini-minigames.test.mjs` |
| `??` | `scripts/prepare-map-geometry-repairs.mjs` |
| `??` | `scripts/prepare-minigame-terrain-support.mjs` |
| `??` | `scripts/prepare-npc-models.mjs` |
| `??` | `scripts/prepare-npc-poses.mjs` |
| `??` | `scripts/prepare-saloon-shelf-props.mjs` |
| `??` | `scripts/prepare-tripo-runtime.mjs` |
| `??` | `scripts/queue-all-weapons-text3d.mjs` |
| `??` | `scripts/queue-saloon-drinks-text3d.mjs` |
| `??` | `scripts/render-drink-thumbs.mjs` |
| `??` | `scripts/render-gunsmith-weapon-previews.mjs` |
| `??` | `scripts/render-model-preview.mjs` |
| `??` | `scripts/render-saloon-drinks.py` |
| `??` | `scripts/repair-auction-interior-furniture.mjs` |
| `??` | `scripts/repair-chapel-fixtures.mjs` |
| `??` | `scripts/repair-grounded-access.mjs` |
| `??` | `scripts/repair-house-frontage-road.mjs` |
| `??` | `scripts/repair-interior-materials.mjs` |
| `??` | `scripts/repair-level-access.mjs` |
| `??` | `scripts/repair-loft-storage.mjs` |
| `??` | `scripts/repair-residential-furniture.mjs` |
| `??` | `scripts/repair-road-endpoint-fades.mjs` |
| `??` | `scripts/repair-second-saloon-photo.mjs` |
| `??` | `scripts/road-endpoint-fades.mjs` |
| `??` | `scripts/road-endpoint-fades.test.mjs` |
| `??` | `scripts/source-gate-assemblies.mjs` |
| `??` | `scripts/source-gate-assemblies.test.mjs` |
| `??` | `scripts/source-prop-placement.mjs` |
| `??` | `scripts/source-prop-placement.test.mjs` |
| `??` | `scripts/sync-h4r134-done.mjs` |
| `??` | `scripts/sync-h4r135-done.mjs` |
| `??` | `scripts/sync-h4r65-done.mjs` |
| `??` | `scripts/sync-h4r73-done.mjs` |
| `??` | `scripts/sync-h4r75-done.mjs` |
| `??` | `scripts/sync-h4r79-done.mjs` |
| `??` | `scripts/sync-h4r82-done.mjs` |
| `??` | `scripts/sync-s1-done.mjs` |
| `??` | `scripts/templates/gemini-golf-map.js` |
| `??` | `scripts/templates/gemini-kart-map.js` |
| `??` | `scripts/test-source-boundary.mjs` |
| `??` | `scripts/test-tripo-v3.mjs` |
| `??` | `scripts/wait-and-export-german-mazda.mjs` |
| `??` | `scripts/wait-and-export-mazda323f.mjs` |
| `??` | `supabase/.temp/cli-latest` |
| `??` | `tmp-grep.txt` |
| `??` | `tmp-lines.txt` |
| `??` | `tools/asset_filter.py` |
| `??` | `tools/audit_valentine_boundary.py` |
| `??` | `tools/audit_valentine_interiors.py` |
| `??` | `tools/audit_valentine_map_symbols.py` |
| `??` | `tools/audit_valentine_world.py` |
| `??` | `tools/create-player-model-variants.py` |
| `??` | `tools/gltf-transform-cli/package-lock.json` |
| `??` | `tools/gltf-transform-cli/package.json` |
| `??` | `tools/measure_pilot_geometry.py` |
| `??` | `tools/parse_rdr3_binary.py` |
| `??` | `tools/prepare-player-model-folders.mjs` |
| `??` | `tools/process_ymap_assets.py` |
| `??` | `tools/rdo_pipeline/src/rdo_pipeline/boundary_registration.py` |
| `??` | `tools/rdo_pipeline/src/rdo_pipeline/interior_sources.py` |
| `??` | `tools/rdo_pipeline/src/rdo_pipeline/model_visibility.py` |
| `??` | `tools/rdo_pipeline/src/rdo_pipeline/source_scene.py` |
| `??` | `tools/rdo_pipeline/tests/test_boundary_registration.py` |
| `??` | `tools/rdo_pipeline/tests/test_interior_sources.py` |
| `??` | `tools/rdo_pipeline/tests/test_model_visibility.py` |
| `??` | `tools/rdo_pipeline/tests/test_source_scene.py` |
| `??` | `tools/references/CodeWalker/` |
| `??` | `tools/references/Sollumz/` |
| `??` | `tools/references/Sollumz_RDR/` |
| `??` | `tools/references/fivem/` |
| `??` | `tools/references/glTF-Transform/` |
| `??` | `tools/register_valentine_boundary.py` |
| `??` | `tools/schema-test-runtime/package-lock.json` |
| `??` | `tools/schema-test-runtime/package.json` |
| `??` | `tools/sync_textures_to_client.py` |
| `??` | `tools/test_player_model_variants.py` |
| `??` | `tools/validate_content_catalogs.py` |

## Latest isolated checkpoint · 2026-11-13

- Refresh point: HEAD `e05062d21beea552df9a3e5a7f184d44aa3cf135`; `git status --porcelain -uall` reports 702 paths. This is a fresh count only; each remaining path's origin and intended destination are still unverified.
- No source changes were made. This entry only records the current checkout boundary; it does not resolve provenance or satisfy the remaining group decisions.

## Current checkout refresh · 2026-11-13 22:36:01 +01:00

- Branch codex/valentine-livefeedback-access; HEAD $(git rev-parse HEAD); git status --porcelain -uall reports 701 paths. This snapshot includes the modified AGENTS.md and other mixed user/worktree changes.
- This is a presence/status refresh only. It does not establish authorship, source branch, or intended destination for any remaining path. No unrelated paths were staged or modified.
