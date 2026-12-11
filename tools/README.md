# Tools Architecture & Tooling Taxonomy

This document outlines the strict monorepo governance and taxonomy rules regarding tool placement, scripts, and local binaries.

## 1. Directory Structure & Lifecycle Separation

| Directory | Type | Lifecycle & Git Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `tools/` | Production Monorepo Tools | Tracked in Git | Source scripts (Python, Node.js) for map analysis, catalog validation, coordinate conversion, and pipeline utilities. |
| `tools/references/` | Upstream References | Tracked in Git (Read-Only) | Reference specifications and reverse-engineering implementations of RAGE formats (CodeWalker, Sollumz, Sollumz_RDR, FiveM, glTF-Transform). Never modified during gameplay code authoring. |
| `apps/tools/` | Local Executable Binaries | Git-Ignored (`/apps/tools/`) | Machine-specific runtime binaries (e.g. `Blender/blender-3.2.2-windows-x64/blender.exe`). Must never be committed to repository. |
| `scripts/` | Project Tasks & Lifecycles | Tracked in Git | CI/CD hooks, governance gatekeepers, test harness scripts, asset packaging, and agent handoff scripts. |
| `scripts/rigging/` | 3D Rigging Pipeline | Tracked in Git | Automated batch rigging and bone-weighting scripts for NPCs and animals (`batch_rig_threejs.py`, `batch_rig_animals.py`) and their generation reports. |

## 2. Governance Rules
1. **Single Source of Truth:** Do not duplicate tool scripts across root and subfolders.
2. **Binary Isolation:** Binaries (like Blender, Python virtual environments, or compiled executables) must stay strictly in git-ignored locations such as `/apps/tools/` or virtual environments.
3. **Reference Integrity:** Do not import runtime game dependencies from `tools/references/`. They are documentation and reverse-engineering references only.
