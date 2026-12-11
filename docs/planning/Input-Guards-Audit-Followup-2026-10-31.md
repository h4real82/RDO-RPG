# H4R-33 Input- und Lifecycle-Guards Audit – 31.10.2026 (Gemini)

Fortsetzung des H4R-33 Audits basierend auf der Codex-Übergabe vom 31.10.2026.
Geprüft und gehärtet wurden die Venue-, Minigame-, Dialog- und Menü-Eingabepfade sowie Event-Listener-Absicherungen im aktiven Workspace `codex/rdo-restart-foundation`.

## 1. Analysierte Schwachstellen & Behebungen

### `VenueDialog.ts` (Gehärtet)
- **Modifizierte Escape-Tasten**: Das Abfangen von `Escape` ignorierte zuvor Tastatur-Modifikatoren (`Ctrl`, `Alt`, `Meta`). Dadurch wurden Betriebssystem-Shortcuts und Tastenkombinationen wie `Ctrl+Escape` vorzeitig geschluckt. Wurde korrigiert: Modifikatoren und `event.isComposing` werden ignoriert.
- **Konsumierte Ereignisse**: `event.defaultPrevented` und `isDetachedTarget(event)` werden defensiv geprüft.
- **Tab-Falle (Focus Trapping)**: Tab-Navigation innerhalb offener Modale schluckte zuvor auch `Alt+Tab` (OS-Fensterwechsel). Nun werden Modifikatoren ignoriert und die zirkuläre Tab-Falle (Wrap-around von erstem zu letztem Element und umgekehrt) greift zuverlässig nur bei unmodifiziertem `Tab` / `Shift+Tab`.
- **Button-Ownership**: Bei Button-Klicks wird nun explizit `this.panel.contains(el)` geprüft. Falls ein Steuerelement aus dem Dialog herausgelöst und anderweitig im DOM platziert wird, feuert die Aktion nicht mehr unberechtigt.
- **Defensive onClose-Ausführung**: `this.onClose()` wurde in einen `try...catch`-Block gekapselt, sodass Fehler in externen Callbacks weder die DOM-Bereinigung noch die Fokus-Rückgabe an `this.previous` abbrechen.
- **Neue Testsuite**: [VenueDialog.test.ts](file:///apps/client/src/game/venues/VenueDialog.test.ts) mit 13 Tests hinzugefügt (davon 6 vor dem Fix reproduzierbar rot, jetzt 13/13 bestanden).

### `MusicPlayer.ts` (Gehärtet)
- **Initiale Accessibility-Rolle**: Das Panel initialisiert nun sofort `role="region"` und `aria-label="Musikplayer"` (zuvor erst nach dem ersten Einklappen via `collapse()`).
- **Modifizierte Tasten**: `Escape` und `Tab` prüfen Modifikatoren (`Ctrl`, `Alt`, `Meta`), um kein `Alt+Tab` abzufangen.
- **Button-Ownership & Detached Targets**: Buttons prüfen `this.panel.contains(button)` und `isDetachedTarget`.
- **Neue Testsuite**: [MusicPlayer.test.ts](file:///apps/client/src/game/venues/MusicPlayer.test.ts) mit 7 Tests hinzugefügt (davon 3 vor dem Fix reproduzierbar rot, jetzt 7/7 bestanden).

### `menu.ts` (Gehärtet)
- **Tastatur-Guards**: Keydown fängt `Alt+Tab` (Logbuch-Toggle) und `Ctrl+F` / `Ctrl+E` (Fast Travel / POI) nicht mehr ab.
- **Editierbare Elemente**: Ignoriert Tasten, wenn ein `input`, `textarea` oder `contenteditable`-Element fokussiert ist.
- **Konsumierte Ereignisse**: `event.defaultPrevented` und `isDetachedTarget` werden beachtet.
- **Sauberes Fallback-Menü**: Unbekannte POI-Kategorien öffnen ein standardisiertes Fallback-Menü mit funktionierendem Schließen-Button und `try...catch`.
- **Neue/Erweiterte Testsuite**: [menu.test.ts](file:///apps/client/src/menu.test.ts) mit 6 Tests (davon 4 vor dem Fix reproduzierbar rot, jetzt 6/6 bestanden).

### `Darts301.ts` (Gehärtet)
- **Konsumierte & Detached Events**: Keydown und Klicks prüfen `defaultPrevented`, `isDetachedTarget`, `isComposing` und Modifikatoren.
- **Tab-Navigation**: Prüft `buttons.length > 0`, bevor `preventDefault()` aufgerufen wird.
- **Button-Ownership**: Klickprüfungen validieren `p.contains(target)`.
- **Fokus-Wiederherstellung**: `dispose()` kapselt `this.previous.focus()` in `try...catch`.
- **Neue Testsuite**: [Darts301.test.ts](file:///apps/client/src/game/minigames/darts/Darts301.test.ts) mit 6 Tests (davon 2 vor dem Fix reproduzierbar rot, jetzt 6/6 bestanden).

### Weitere Code Guard Nachbesserungen
- **`LocalAccountStore.ts` & `WalletService.ts`**: Event-Dispatch-Listener fangen Listener-Exceptions defensiv ab, sodass Fehler in Abonnenten den Aufrufer nicht crashen. Getestet in [Economy.test.ts](file:///apps/client/src/game/economy/Economy.test.ts) (9/9 bestanden).
- **`MemorialRoom.ts`**: Event-Listener für `MEMORIAL_CHANGED_EVENT` mit `try...catch` und Null-Checks abgesichert.
- **`main.ts`**: Event-Nullcheck und `isDetachedTarget` für den Start-Fehler-Close-Button ergänzt.
- **`AppShell.ts` & `MapInspector.ts`**: Defensive Null-Checks vor `event.defaultPrevented` ergänzt, um TypeErrors bei synthetischen/leeren Events zu verhindern.
- **`ValentineRuntime.ts`**: Type-Guard für `event.key` in `onKeyUp`.
- **`scripts/gemini-handoff.test.mjs`**: Windows Symlink/Junction-Tests fangen fehlende Berechtigungen (`EPERM`) ohne Developer Mode als Skip ab (11 bestanden, 2 übersprungen, 0 Fehler).

## 2. Testergebnisse & Build Gate

- **Client Tests**: **515 Tests in 104 Testdateien** erfolgreich bestanden (zuvor 482 in 101 Testdateien, +33 neue Tests).
- **Handoff Tests**: 13 Tests (11 passed, 2 skipped, 0 failed).
- **Build Gate**: `pnpm -r build` (TypeScript-Kompilierung aller Pakete und Vite-Client-Bundle) erfolgreich mit Exit-Code 0 abgeschlossen.
