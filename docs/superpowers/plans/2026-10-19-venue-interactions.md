# Venue interactions implementation plan

> Execution: superpowers:executing-plans, inline in the existing Restart worktree. No new agent or deployment required.

Goal: near-only piano music, practice poker, bartender orders and an authenticated bank desk.
Architecture: building actions own coordinates; Runtime resolves a nearby action through the existing floor/reachability gate. DOM panels capture input. Music lives for the saloon visit, all panels dispose with the runtime. Poker owns separate practice chips. AccountStore performs a sale and coin credit in one database transaction using existing tables.
Spec: user request 19.10.2026 and AGENTS.md. No shared music, multiplayer poker, trophy awards or live schema changes claimed.

- [x] Write and run failing Poker rules, stream lifecycle and atomic bank sale tests.
- [x] Add server-owned versioned sale catalog and authenticated GET/POST bank routes. Test ownership, retries, depleted items, unknown types and rollback. Existing account session/CSRF guards remain authoritative.
- [x] Add focused venue panels (MusicStream, BankDesk, VenuePanel) and local Poker module/variant; deterministic rules separate from DOM. Test malformed URLs, pending play cancellation and stale requests.
- [x] Extend building action schema/selection, wire all actions into F/button/context paths, preserve Darts aria label and input guards. Sort competing hints by distance. Escape closes panels before system menu.
- [x] Add authored cards at green table, bartender and bank counter/clerk. Preserve source assets; use available wood textures for bank authored fixtures; no original NPC provenance claim.
- [x] Run unit suites, required npx pnpm -r build and serial browser venue/porch/bank checks. Record evidence and remaining online/account-configuration gates in Linear and documentation.

Review focus: account changes between quotes and sale; same request retried after response loss; pending media after leaving room; action anchor inside furniture; context-menu/Escape input when panels open; decorative cards never expose real multiplayer state.

Final evidence: docs/planning/Venue-Interaktionen-2026-10-19.md. Backend remains unconfigured locally; online/provider/trophy acceptance explicitly open in Linear. Ruling: reuse existing account tables and auth contract, no new Supabase SDK/API or schema changes; separate local poker chips and cosmetic orders from persistent bank sales.
