# H4R-33 Active Input Guards

> Execute inline using executing-plans and TDD; one independent final review. User explicitly authorizes continuous work without further confirmations.

Goal: active Restart default game, DEV app and inspector ignore consumed/editing/detached input and survive a recoverable frame exception. Spec: H4R-33 acceptance, current AGENTS.md Code Guard and existing App-Architecture input contract. No geometry, auth or visual redesign.

Bounded design: retain existing listeners and frame loop. Share only a tiny editable-target predicate; suppress modifiers/composition/repeat interactions, gate inactive roots and detached targets, and schedule the next frame in finally after clearing movement on an exception. Keep current Escape/Tab modal ownership. Legacy menu/ThreeWorld files are not imported by these entrypoints and are explicitly outside this verification.

Review Focus:
1. Browser shortcuts, IME and editable empty/plaintext-only elements must not move the character or open POIs.
2. Detached event targets must not activate navigation; a detached world root must not accept invisible gameplay input.
3. One HUD/frame failure must not leave stale movement or stop all later frames; persistent errors must not flood logs.
4. POI unknown-category fallback, Tab/Escape and app unknown routes retain a keyboard exit.
5. Listener disposal and async inspector clipboard completion must not revive detached UI.

## Task 1: Reproduce, then harden active callbacks and loop

- [x] Add unit tests for modified/composing/repeated E and consumed input; run RED.
- [x] Add real browser cases for shortcuts, editable fields, removed root/targets, one-shot HUD failure, unknown POI/route; run RED and preserve report.
- [x] Implement minimal guards in InteractionRuntime, ValentineRuntime, AppShell, MapInspector and fallback/startup buttons. Tiny shared `game/input/InputTarget.ts` only if reused.
- [x] Run focused and full client tests GREEN; run mandatory build; run browser cases GREEN after build, no concurrent HMR.

Expected: unit/browser failures before fix; all tests and own browser cases pass after, only injected frame error logged as expected.

## Task 2: Review, evidence and user handoff

- [x] Document reachable imports/listener matrix; preserve mixed checkout and local assets.
- [x] One fresh read-only reviewer for this task delta; fix important findings with RED/GREEN and green suite.
- [x] Update H4R-33 with evidence and exact verified scope; leave broader acceptance open if any criterion is not met.
- [x] Link concrete user tasks and prepared intake files; final mandatory build.

Expected: scoped audit/evidence in main and Restart, Linear reflects actual acceptance. No commit, push or production-design takeover in mixed checkout.

Ledger: `data/runtime/valentine/input-guards-2026-10-17/progress.md`. Existing linked Restart worktree reused on codex/rdo-restart-foundation. Preserve this ledger rather than delete uncommitted review evidence. Native Windows commands replace shell-specific helper scripts.
