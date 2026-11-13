# Valentine: App-Planung und nächste Schritte

**Dein ausgefülltes Feedback ist übernommen:** [Auswertung18.10.2026](planning/Feedback-Auswertung-2026-10-18.md), H4R-83–90. Zuerst Festhängen/Recovery; erste Aktivitäten Poker→Bar/Musik→Kino, Testgruppe2–3 insgesamt. Coins, Handel und Preisitems sind als eigene Systeme geplant. Originalfeedback erhalten; keine erneute Prioritäts-/Gruppenabfrage nötig.

Stand: 17.10.2026. Leitauftrag [H4R-54](https://linear.app/h4real82/issue/H4R-54). Die App wird als sozialer Treffpunkt in Valentine geplant: allein erkunden, private Sessions, Begegnungen und vollständige einzelne Aktivitäten. Die Außenwelt ist noch nicht vollständig abgenommen; der große Wald bleibt unzugängliche Kulisse. Begehbare Häuser folgen als eigener Ausbau, zunächst ohne vollständige Einrichtung.

## Einstieg nach deiner Rückkehr

Zum parallelen Mitmachen: [Nebenaufgaben und Vorlagen](Valentine-Nebenaufgaben-2026-10-17.md).

1. **Deine Lieferungen sind übernommen:** [genaue Zuarbeitsliste](Valentine-Benoetigte-Zuarbeit-2026-10-17.md). Alle zuletzt angeforderten Terrainressourcen einschließlich Batch08 sind verarbeitet: 150 Platzierungen / 25 Terrain-Tiles. Aktuell keine weitere Datei oder erneute Archivansicht erforderlich.
2. **Reihenfolge und Aufgaben:** [Meilenstein-Fahrplan](planning/Valentine-Milestone-Roadmap-2026-10-17.md) oder [lesbares Fahrplan-Dokument in Linear](https://linear.app/h4real82/document/valentine-social-hub-meilenstein-fahrplan-8e9b6bab4e03).
3. **Lokale Build-Vorschau:** [Hauptmenü öffnen](http://127.0.0.1:4180/). Der normale Restart-Build startet die App-Shell; der ausdrücklich ausgewählte Stitch-Screen `3685448016174192a49f29d4d05186f2` führt Header, linkes Directory und drei Moduskarten. DEV bleibt unter [App-Ansicht](http://127.0.0.1:4178/?view=app-concept) erreichbar. Kein Deployment oder Multiplayer-Nachweis. [Umsetzung und Prüfung](planning/Frontier-Shell-Validation-2026-10-17.md).

## Meilensteinfolge

| Meilenstein | Konkretes Ergebnis |
| --- | --- |
| Außenwelt M0 | Fehlende Original-Terrainquellen, durchgängige Route, passende Client-/Serverkollision. |
| UX | Bildschirm- und Zustandsplanung, Modusvertrag, wirkliche Einstellungsfähigkeiten, bedienbare DEV-Probe. |
| S1 | Solo-Lebenszyklus und private Lobby mit servergeprüfter Identität, Einladungen und Wiederverbindung. |
| S2 | Bahnhof-Schaffner und Mechanik-Infostand, Saloon, Chat/Rollen, eigene Getränkekarte und geprüfte Musikadapter. |
| S3 | Gemeinsamer sicherer Tischkern; zuerst Mäxchen, anschließend Poker und Skat als getrennte vollständige Spiele. |
| S4 | Kino nach Providerprüfung, Pferderennen nach Routenabnahme, persistenter Erinnerungsraum nach Interior-/Eigentumsprüfung. |

Fünf neue native Linear-Meilensteine und 28 Aufgaben H4R-55–82 ergänzen die bestehenden Phasen. Jede Aufgabe hat Akzeptanzkriterien und echte Blocker. Planung ist abgeschlossen, wenn diese Artefakte geprüft vorliegen; die implementierten Aktivitäten werden jeweils separat abgenommen. Keine erfundenen Termine oder Zusagen aus Stitch-Demowerten.

## Die ausgearbeiteten Pläne

| Plan | Inhalt | Linear |
| --- | --- | --- |
| [Bildschirme](planning/App-Screens-2026-10-17.md) | aktueller Stitch-Abgleich, Ansichten, Navigation, Desktop/Mobil, Fokus, Fehler- und Leerzustände | [H4R-55](https://linear.app/h4real82/issue/H4R-55) |
| [App-Architektur](planning/App-Architecture-2026-10-17.md) | Solo/Multiplayer, Browser/Discord, Renderer, Sitzung, Eingabefokus, Identität und Speichertrennung | [H4R-56](https://linear.app/h4real82/issue/H4R-56) |
| [Einstellungskatalog](planning/App-Settings-2026-10-17.md) | Optionen, Defaults, Zuständigkeiten, tatsächliche Fähigkeiten und notwendige Adapter | [H4R-57](https://linear.app/h4real82/issue/H4R-57) |
| [Aktivitäten](planning/Valentine-Activities-2026-10-17.md) | Orte, Teilnahme, Regeln, private Karten/Würfel, kosmetische Getränke und Erinnerungen | [H4R-58](https://linear.app/h4real82/issue/H4R-58) |
| [Medien-Machbarkeit](planning/Media-Feasibility-2026-10-17.md) | Musik und Video getrennt nach Anbieter/Plattform; lokale Zustimmung, Synchronisation, Fehler und Abnahmen | [H4R-70](https://linear.app/h4real82/issue/H4R-70), [H4R-76](https://linear.app/h4real82/issue/H4R-76) |

Die sieben zugehörigen Dokumente sind außerdem als native Projektdokumente in [Linear](https://linear.app/h4real82/project/rdo-rpg-d9ca7fe5de94) gespeichert. Quellinventare liegen unter `docs/planning/evidence/`.

## Bereits bedienbarer DEV-Prototyp

[H4R-59](https://linear.app/h4real82/issue/H4R-59) verbindet Hauptmenü, Moduswahl und die tatsächlich vorhandene Solo-Quellszene. Systemmenü, Fortsetzen/Verlassen, Ladeabbruch, Startfehler mit Wiederholung und unbekannte Ansichten haben einen sicheren Rückweg. Textgröße, reduzierte Menüanimationen und Render-Auflösung wirken tatsächlich und werden lokal gespeichert. Multiplayer und Aktivitäten sind als geplant gekennzeichnet.

Code liegt im vorhandenen Restart-Worktree:

```text
C:\Users\h4rea\.codex\worktrees\rdo-restart-foundation\RDO-RPG
```

Start bei beendetem Server, aus diesem Ordner:

```powershell
npx pnpm --filter @rdo-rpg/client dev -- --host 127.0.0.1 --port 4178
```

Benötigt werden die vorhandenen lokalen Runtime-Dateien des Restart-Worktrees. Standardvorschau und `?view=inspector` bleiben eigene Einstiege. Es gibt in diesem Konzept noch keine Online-Lobby, Medienwiedergabe oder fertigen Minigames.

Prüfdetails und Ergebnis: [DEV-Abnahme](planning/App-Concept-Validation-2026-10-17.md). Die Quellwelt- und Multiplayer-Abnahmen bleiben eigene offene Aufgaben.
