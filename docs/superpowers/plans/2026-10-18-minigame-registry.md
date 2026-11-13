# Minigame-Register und individuelle Spielordner – Migrationsplan

> **For agentic workers:** Use superpowers:executing-plans to implement task-by-task. Bestehende autonome Freigabe nutzen; keine neue Bestätigungsschleife. Datenkatalog ist angelegt, Runtime-Migration noch offen.

**Goal:** Jedes Spiel individuell anpassen, gemeinsame Teilnahme/Rückkehr wiederverwenden und Spielregeln von Hauskoordinaten trennen.

**Architecture:** `data/reference/minigames/registry.json` indiziert `game.json` und Varianten pro Spiel. Runtime-Definitionen laden Regeln/Ansichten aus eigenen Unterordnern; ein gemeinsamer Host besitzt Lifecycle/Input/Fokus, während Gebäude-Floor-Aktionen nur Spiel-/Varianten-IDs referenzieren.

**Tech Stack:** bestehendes TypeScript/Vite/Vitest/Three-Umfeld; keine neue Bibliothek erforderlich.

**Spec:** `docs/planning/Gebaeude-Minigame-Register-2026-10-18.md`. Linear H4R-96; gemeinsame Online-Teilnahme unter H4R-64.

## Globale Vorgaben und Review

- Nur Darts besitzt aktuell eine lokale Implementierung. Weitere12 Katalogeinträge aktivieren kein Spiel.
- Der bestehende Darts-Schnitt bleibt sechs Würfe mit50/25/10/0 Punkten, ohne501/Einsätze/Speicherung/Multiplayer. Variantenwerte erst nach Anschluss tatsächlich konfigurierbar nennen.
- Keine Weltkoordinaten in Spielregeln; keine privaten Karten/Würfel in Zuschaueransichten. Online-Regeln serverautoritativ in getrenntem Adapter.
- Exit/Escape/Abbruch, Inputfang, Fokus, Dispose und erneutes Öffnen müssen ohne Listener-/Animationsreste funktionieren.
- Vor GPU-Prüfung finalen Pflicht-Build ausführen; während Prüfung nicht editieren/bauen.

## Task 1 – Datenkatalog und Definitionen

- [x] Registry,13 getrennte Spielordner und bestehende Valentine-Darts-Variante anlegen.
- [x] IDs, Dateireferenzen, Gebäude-Verweise und Variantenidentität prüfen (`python tools/validate_content_catalogs.py`).
- [x] Neu: `apps/client/src/game/minigames/MinigameRegistry.ts`, `types.ts`, `MinigameRegistry.test.ts`. Interface `MinigameDefinition {id, status, modes, variants, load}`; `load` ist typisierter Lazy-Adapter, kein ausführbarer Code aus unvalidierten JSON-Strings.
- [x] Fehlende IDs/Varianten sauber ablehnen; geplante Spiele nicht öffnen. Tests für doppelte Definition, falsche Variante und nicht verfügbare Fähigkeit; Pflicht-Build.

## Task 2 – Lokalen gemeinsamen Host kapseln

- [x] Neu: `MinigameHost.ts/.test.ts` mit `open(gameId, variantId, venue): Promise<void>`, `close()`, `dispose()` und Zustand `idle/loading/active/leaving/error`.
- [x] Welt-/Kameraeingabe und Fokus erfassen; gleichzeitiges zweites Öffnen, abgebrochenes Lazy-Laden, Sessionende und Fehler behandeln. Ein gemeinsamer Host ersetzt nicht den servergeprüften Online-Kern H4R-64.
- [x] Tests für Escape, Wiederöffnung, fehlgeschlagene Module und Dispose während Laden; Pflicht-Build.

## Task 3 – Darts ohne Verhaltensänderung migrieren

- [x] Neue Spielablage `minigames/darts/definition.ts`, `rules.ts`, `DartsGame.ts`, `DartsGame.css`, `rules.test.ts`.
- [x] Bisherige `activities/SaloonDarts.ts/.css` und `SaloonDartsRules.ts/.test.ts` gezielt übertragen; Variante schema-/wertegeprüft einlesen und alle sechs-Wurf-/Wertungs-/Resetfälle beibehalten.
- [x] Venue/Anker aus Gebäude-/Floor-Aktion übergeben; Regeln enthalten keine Saloon-Koordinaten. Tests zeigen, dass zwei Varianten nicht gegenseitig ihre Einstellungen/Zustände verändern.
- [x] Alte Imports/Listener erst nach Paritätsnachweis entfernen. Pflicht-Build und serieller Browserlauf Straße/Innenraum → Darts → Welt; Desktop/schmal, Eingabesperre und Fokus prüfen.

## Task 4 – Register aktivieren und Folgespiele anbinden

- [x] `ValentineRuntime.ts` und Aktionsauflösung verwenden ausschließlich den Registry/Host-Einstieg. `runtimeRegistryWired` erst nach diesem Schritt umstellen.
- [ ] H4R-64 ergänzt Online-Join/Leave/Reconnect/Capacities über eigene Akzeptanz. Keine lokale Dartsprüfung als Multiplayerabnahme ausgeben.
- [ ] Poker, Mäxchen, Skat und weitere Spiele bleiben eigene Implementierungsaufträge mit eigenen Regeln, Ansichten und Tests. Gemeinsame kleine Regeltypen wiederverwenden, ohne Spielvarianten zu einem monolithischen Modul zusammenzuziehen.


Nach Freigabe umgesetzt: Registry und lokaler Host, eigener Darts-Codeordner, validierte Variante, tatsächliche Runtime-Verweise. Tests für unbekannte/geplante Spiele, falsche Varianten, abgebrochenes/spätes/fehlgeschlagenes Laden, Reopening, Dispose und unabhängige Varianten bestanden. Browser: Floor-Klick → naher Darts-Wandanker → Spiel/Wurf/Eingabesperre → Escape → begehbare Welt; Produktion Desktop/mobil ebenfalls bestanden. Gesamt-Online-Kern und weitere Spiele bleiben eigene offene Aufträge.
