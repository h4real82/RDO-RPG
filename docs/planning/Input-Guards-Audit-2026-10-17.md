# H4R-33: Eingabe- und Loop-Prüfung

Stand 17.10.2026. [H4R-33](https://linear.app/h4real82/issue/H4R-33). Geprüft wird der aktive Restart auf `codex/rdo-restart-foundation`, bestehender gemischter Arbeitsstand erhalten. Keine Geometrie-/Assetänderung: Quellszene weiterhin 146 Platzierungen/21 Terrain-Tiles. Keine Aussage über vollständige Map-/Server-/Multiplayer-Abnahme.

## Aktive Eingabewege

Der reproduzierbare TypeScript-Importaudit `node scripts/audit-active-inputs.mjs` folgt `main.ts` einschließlich der beiden DEV-Imports. Er findet **28 lokale TS-Module, 11 direkte Listener-Registrierungsstellen und 16 Registrierungen über vorhandene Guard-Wrapper**. Das sind Quellstellen, keine Behauptung über die Zahl gleichzeitig registrierter Listener. Externe Pakete und nicht importierte Dateien sind getrennt ausgewiesen.

| Aktiver Pfad | Prüfung und Korrektur |
| --- | --- |
| `main.ts` | Fehlender Root führt zum schließbaren Startfehler. Close ignoriert bereits entfernte Panels, Callback mit try/catch. |
| `ValentineRuntime.ts` | Keydown, Keyup, Wheel, Blur, Visibility und Startup-Abbruch defensiv. Shortcuts/IME/konsumierte Ereignisse und entfernte Wurzeln/Ziele steuern die Welt nicht. Textfokus stoppt gehaltene Bewegung. Tastenwiederholung nach Fokus-/Menüwechsel reaktiviert sie erst nach frischem Tastendruck. |
| `InteractionRuntime.ts` | Keine E-Interaktion bei Ctrl/Meta/Alt, Komposition, konsumiertem Ereignis oder Wiederholung. Bereits konsumiertes Escape gehört der oberen Ebene. E/Tab/Escape/F ohne POI bleiben bedienbar. |
| `FallbackMenu.ts` | Unbekannte Kategorie hat einen fokussierten Schließen-Knopf. Tab bleibt im Dialog; Escape schließt die oberste Ebene und gibt Fokus zurück. Modifiziertes Escape und konsumierter Click schließen nicht eigenmächtig. Entfernte Ziele werden ignoriert. |
| `AppShell.ts` | Delegierte Aktionen prüfen Lebenszyklus, Verbindung und Ziele. Bereits konsumierte Ereignisse und Browser-/IME-Tasten werden respektiert. Unbekannte Route hat Rückweg. Bestehende Pausen-/Modalzuständigkeit bleibt bestehen. |
| `MapInspector.ts` | Delegierte Listener ignorieren entfernte Ziele und konsumierte Ereignisse; F2/Zoom während Texteingabe unterbleiben. Kopieren gehört jetzt zum gemeinsamen Listener-Cleanup; verspätete Clipboard-Ergebnisse verändern keine entfernte UI. |
| Frame-Loop | Nächster Frame wird in `finally` geplant. Fehler löschen Bewegungszustand; bis zu einem erfolgreichen Frame bleibt Bewegung gesperrt. Aufeinanderfolgende Fehler werden einmal protokolliert, nach Erholung ein neuer Fehler wieder sichtbar. |

Ein kleiner gemeinsamer Helfer `game/input/InputTarget.ts` nutzt native Editierbarkeit einschließlich `contenteditable=""` und `plaintext-only`; keine zweite Actionmap oder neue UI-Architektur.

## Reproduzierte Fehler und Prüfung

Vor Produktionsänderungen: zwei neue Unit-Fälle scheiterten. Browserproben reproduzierten Shortcut-Durchreichung, falsches E in editierbaren Elementen, weiterlaufende gehaltene Bewegung, unsichtbare Interaktion nach Root-Entfernung, entfernte Inspector-Buttons, konsumierte App-Clicks und den Abbruch der Frame-Kette durch einen echten HUD-Setterfehler. Weitere getrennte RED-Proben bestätigten modifiziertes Escape/konsumiertes Close im POI-Dialog sowie wieder einsetzende Bewegung durch Auto-Repeat nach Fokusfreigabe.

Nach Korrektur:

- **85 Client-Tests in 21 Dateien bestanden**; die zwei neuen InteractionRuntime-Fälle zuvor rot.
- **Zwölf Browserfälle bestanden**, keine unerwarteten JS-/HTTP-/Konsolenfehler. Die absichtlich ausgelösten HUD-Fehler stehen getrennt unter `injected`: ein einzelner Fehler und eine Folge von drei Fehlern mit nur einem Logeintrag pro Folge; anschließend laufen echte Frames weiter.
- Inhaltsbearbeitung mit leerem/`true`/`plaintext-only`-Attribut, Stoppen gehaltener Bewegung, Auto-Repeat und anschließender frischer Tastendruck tatsächlich geprüft.
- Fehlende POI-Nähe, Testkategorie `unknown-guard-fixture`, Tab/Escape/F und schließbare unbekannte App-Ansicht berücksichtigt. Das Testfixture ändert nur die Kategorie bestehender POI-Daten im Testbrowser, keine Produktionsplatzierung.
- **Zehn vollständige App-Sessionzyklen bestanden**, keine unerwarteten Fehler: echter Solo-Start, Pause/Fortsetzen, Ladeabbruch, später alter Rücklauf, Fehler/Retry und wiederholtes Verlassen. Der absichtlich injizierte Manifest-503 bleibt getrennt als erwarteter Fehler erfasst. Bei DPR 2 reduziert Pixelcap 1 die echte Canvasbreite von 2880 auf 1440 bei 1440 CSS-Pixeln.
- Pflicht-Build `npx pnpm -r build`: Exit 0. Bestehende Vite-CJS-/Bundlegrößenhinweise bleiben.

Ein unabhängiges Abschlussreview fand eine P2-Lücke beim Inspector-Mausrad: Ctrl+Wheel und Textfokus wurden noch abgefangen. Die ergänzte Browserprobe scheiterte vor der Korrektur mit konsumiertem Ctrl+Wheel. Danach bleiben das Ereignis unberührt und die Ansichtshöhe unverändert, auch bei Textfokus; normales Mausradzoom funktioniert weiterhin. Erneut 85 Unit-Tests, Pflicht-Build und alle zwölf Browserfälle grün. Keine weiteren Findings im vereinbarten Reviewumfang; der Reviewer führte zusätzlich selbst einen erfolgreichen Build aus.

Ein erster Frame-Test verwendete einen zu frühen Vergleichszähler und war zu schwach. Er wurde vor der Korrektur auf den exakt im geworfenen HUD-Setter erfassten Zähler umgestellt und schlug danach erwartungsgemäß fehl. Ein ungültiges Testfixture für die `contentEditable`-Property wurde durch das echte leere HTML-Attribut ersetzt; auch dieser Fall wurde vor dem Fix erneut rot geprüft.

## Evidenz und Reproduktion

```powershell
npx pnpm --filter @rdo-rpg/client test
npx pnpm -r build
# Erst nach abgeschlossenem Build, bei laufendem Restart-Client:
node scripts/e2e-input-guards.mjs http://127.0.0.1:4178 green
node scripts/e2e-app-concept.mjs http://127.0.0.1:4178
node scripts/audit-active-inputs.mjs
```

Rohberichte ignoriert unter `data/runtime/valentine/test-artifacts/input-guards/`: `red-report.json`, `modal-red-report.json`, `repeat-red.json`, `wheel-red-report.json`, `green-report.json` und Screenshots. Importinventar, vor Änderung erhaltene Quelldateien und Task-Diff liegen unter `data/runtime/valentine/input-guards-2026-10-17/`. Lebenszyklusbericht unter `test-artifacts/app-concept/report.json`. Eine kompakte prüfbare Zusammenfassung liegt unter [evidence/input-guards-2026-10-17.json](evidence/input-guards-2026-10-17.json).

## Umfangsgrenze

`src/menu.ts`, `src/world/ThreeWorld.ts` und `src/world/MinimapSystem.ts` sind in diesem aktiven Einstieg **nicht erreichbar**. Ihre bloße Existenz wurde nicht als aktive Ausführung gewertet. Der ältere Main-Client und seine Netzwerk-/UI-Pfade sind damit nicht pauschal geprüft. Vor produktiver Nutzung dieser Altpfade ist eine eigene Revalidierung nötig. Ebenso ist dies keine Fehlerfreiheit fremder Bibliotheken oder eine visuelle Freigabe des vorläufigen Stitch-Designs.

Der begrenzte Audit schützt die aktuellen Standard-/App-/Inspector-Pfade. Keine neue Featureimplementierung für Menükategorien oder Multiplayer, keine Veröffentlichung und kein Commit/Push im gemischten Stand.

Unabhängige Benutzeraufgaben mit genauen Vorlagen und Ablagen: [Nebenaufgaben](../Valentine-Nebenaufgaben-2026-10-17.md). Aktuell kein weiterer belegter OpenIV-Modellexport erforderlich.
