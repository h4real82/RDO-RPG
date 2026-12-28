# Governance · Zentrale Shortcuts-Konfiguration

**Single Source of Truth:** `packages/shared/src/shortcuts.ts` (`@rdo-rpg/shared`).

## Verbindliche Regel für Planung & Implementierung
Wenn in einem Linear-Issue, einer Spezifikation oder im Code ein neuer Shortcut auftaucht:

1. **Passende Gruppe wählen** (`tactical-map`, `world`, `vehicle`, `tactical-briefing`, `editor`, `minigames`, `dev` oder neue Gruppe anlegen).
2. **Scope korrekt setzen:**
   - `global` kollidiert mit `global`, `world` und `vehicle`.
   - `world` kollidiert mit `global` und `world`.
   - `vehicle` kollidiert mit `global` und `vehicle`.
   - `tactical-briefing`, `editor`, `dev` und `minigame:<id>` sind isolierte Kontexte.
3. **Eintrag in `packages/shared/src/shortcuts.ts` ergänzen** (`fixed: true` ist den Grundtasten `W/A/S/D`, `Leertaste`, `Shift`, `Esc`, `Tab`, `Enter` und Pfeiltasten vorbehalten).
4. **DE-QWERTZ beachten:** Dead-Keys wie `´` immer mit physischem `code` (`Equal`) über `normalizeShortcutEvent()` / `matchesShortcut()` abfragen. `AltGr`-Zeichen (`[`, `]`) vermeiden oder dokumentieren.
5. **Konfliktprüfung ausführen:**
   ```powershell
   npx pnpm --filter @rdo-rpg/shared build
   npx pnpm shortcuts:check
   ```
6. **Markdown-Export für Linear/Planung:**
   ```powershell
   node scripts/check-shortcuts.mjs --markdown
   ```

## Laufzeit-Anbindung
- **Einstellungen UI:** `apps/client/src/app/AppShell.ts` (*Einstellungen* → **`Shortcuts >`** → **`<`** zum Zurückrollen).
- **Persistenz & Migration:** `apps/client/src/app/AppSettings.ts` (`shortcutOverrides` + automatische Migration älterer `hudMinimap.shortcuts`-Einträge aus RDO-100).
- **Konfliktprüfung bei Umbelegung:** `validateShortcutBinding()` lehnt feste Spieltasten und Doppelbelegungen in überlappenden Scopes ab und nennt die kollidierende Aktion & Gruppe.
