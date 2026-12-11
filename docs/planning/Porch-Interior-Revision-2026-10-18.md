# Veranda, Innenausstattung und Aktionsnähe – 18.10.2026

Grafischer Nachtrag: Der unten dokumentierte Eigenmöbel-Pilot wurde vom Benutzer als zu einfach bewertet. Aktuell sind Originaltheke und Originalmaterialien eingebaut; neuer Stand: [Saloon-Originalassets-2026-10-18.md](Saloon-Originalassets-2026-10-18.md). Frühere Aussagen zu generischen Möbeln beschreiben den Zwischenstand.

## Umfang und Quellen

Korrekturen der fünf Benutzerbilder plus Nachtrag: Darts erst nahe der Scheibe, Schaltfläche schräg darüber. Umsetzung im aktiven Restart-Checkout; keine Produktionsintegration in Main und keine neuen Originalexporte. Die Freigabe für vereinfachte Spielgeometrie bleibt Grundlage.

- Originalhüllen: `data/runtime/valentine/verified-scene/models/valentine/val_03_saloon_ext.glb` und `val_bank.glb`, Transform aus lokalem Manifest.
- `tools/measure_pilot_geometry.py`: beide Hüllen haben etwa 10° bereits in den Meshpunkten. Eine zusätzliche gemeinsame Raumtransformation richtet vereinfachten Boden, Wände, Kollision, Kamera und Aktionsanker danach aus; importierte Originaltransforms bleiben erhalten.
- Saloon: entdrehte Wände ungefähr X ±5,9 und Z −12,05/+9,4. Originalveranda etwa Y 117,92–117,97, eigener Support Y 117,99. Früherer Pilotboden 117,35 war zu niedrig.
- Bank: obere Frontverandadreiecke etwa Y 117,703–117,758; eigener Support korrigiert auf 117,77. Bei 117,82 wurde die sichtbare Planke trotz erreichbarer Rampe teilweise als abweichendes Klickziel abgelehnt. Der gezielte Browsertest deckte dies auf.
- Innenmerkmale: vorhandene P5-Fotos, besonders `RDR2_R1vpih4Z4M.jpg` und `RDR2_P64uEwCA1U.jpg` unter `D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P5`. Möbel sind eigene vereinfachte Modelle nach diesen Merkmalen, keine behaupteten Originalobjektdateien.

## Issue-Matrix

| Issue / Asset | Ort | Quelle / Zuordnung | Priorität | Umgesetzt / nächste Abnahme |
|---|---|---|---|---|
| Zu niedriger Boden, falsche Ausrichtung | Smithfield’s, Bank | Quellhüllen und Dreiecksflächen | P1 | Gemeinsamer 10°-Raumrahmen, Bodenhöhe und begrenzter Grundriss korrigiert; Bank und Saloon per Maus hinein/hinaus geprüft. |
| In Veranda versunkene Figur / sichtbarer Rampenteppich | Smithfield’s | Originalveranda und drei Stufenzugänge | P1 | Kurze unsichtbare Rampen nur unter den Stufen, angehobene Verandafläche; Quellplanken bleiben sichtbar. Alle drei Zugänge per echter Klickbewegung geprüft. Spieler-Marker bleibt vor transparenten Quellflächen erkennbar. |
| Aktion von der Straße, zu große Reichweite | Darts, Saloon-Erdgeschoss | Gebäude-/Aktionsregister | P1 | Straßenanker entfernt; nur aktiver Innenraum und weniger als 1,8 m horizontal zur Scheibe, zusätzlich erreichbarer Standplatz. F, Kontext und Schaltfläche nutzen dieselbe Verfügbarkeit. |
| Darts-Schaltfläche verdeckt Scheibe | Rückwand des Saloon | Eigener registrierter Wandanker | P1 | Schräg oberhalb mit seitlichem Rand-Fallback; Statusleiste innen unten. Desktop-Test prüft Abstand zu Scheibe und Statusanzeige, Hochformatbild vorhanden. |
| Bankausgang nur per Tastatur erreichbar | Bank / beide Piloten | Registrierte Türschwellen | P1 | Türziel funktioniert in beide Richtungen; naher Ausgang ist bedienbarer Button. Vollständiger Mausweg hinein/hinaus geprüft. |
| Blockmöbel ohne erkennbare Funktion | Smithfield’s | P5-Innenfotos; Original-Möbeldateien [FLAG: Data Missing], eigene Ersatzgeometrie | P2 | Profilierte Theke mit Rückbuffet, Regalböden/Flaschen, Bein-Tische mit Stühlen, Klavier mit Tasten und Bank, Teppich und gerahmte eigene Bilder. Bewusst vereinfachter Stil; keine vollständige originale Innenraumabnahme. |
| Wanddarstellung beim Drehen | Aktives Saloon-Geschoss | Eigene Raumgeometrie | P2 | Hohe Rückwände halbtransparent; kameraseitige obere Segmente gleiten auf 0,15, depthWrite=false. Kardinale Wandnormalen korrigiert und getestet. |
| Natives Rechtsklickmenü bei Pause | Spiel, Systemmenü, Minigame/Fallback | Eigene Eingabeoberflächen | P1 | Capture-Guard unterdrückt natives Kontextmenü innerhalb der Spiel-App einschließlich Menü; Produktion Desktop/Hochformat geprüft. |
| Einheitlicher orangebrauner Farbstich | Ortsansicht / Innenraum | Vorhandene Materialien | P2 | Kühles Himmelslicht, neutrales Sonnenlicht und differenzierte Holz-/Wand-/Polsterfarben. Terrain bleibt eine angenäherte Materialvorschau; keine vollständige RDR2-Shaderparität. |

## Frische Prüfung

- Client: 157 Tests in 42 Dateien bestanden, einschließlich 1,7-m-/1,9-m-Nähegrenze, Außen-/Innenkontext, Promptversatz, Rotation, Treppenzugängen, Eingabeschutz und Registry.
- `node scripts/e2e-porch-revision.mjs`: bestanden, Bericht `2026-10-18T15:15:24.773Z`. Alle drei Zugänge, Porchhöhe, keine Außenaktion, Eintritt, möblierter Raum, Laufweg zur Scheibe, Promptabstand, Darts-Wurf/Schließen, Drehung, 430px-Bild und Mausausgang. Keine Browserfehler.
- `node scripts/e2e-bank-context.mjs`: bestanden, Bericht `2026-10-18T15:14:18.707Z`. Frontstufe und registrierte Tür per Maus, isolierter Innenraum und bedienbarer Ausgang, Umgebung anschließend wieder sichtbar. Keine Browserfehler.
- `node scripts/e2e-night-production.mjs`: auf die aktuelle Innenraumregel aktualisiert und bestanden, Bericht `2026-10-18T15:14:49.699Z`. Keine DEV-API, kein Straßen-Darts, contextmenu.defaultPrevented auf Welt und offenem Systemmenü, Fortsetzen und 390px-Ansicht. Darts selbst wird im vollständigen Saloonweg geprüft, nicht mehr vom Straßen-Spawn aus erwartet.
- Lokale Bilder/Berichte: `data/runtime/valentine/test-artifacts/porch-revision/`, `bank-context/`, `porch-menu-production/`. Historische `failure.png` können neben dem abschließend erfolgreichen `report.json` bestehen; letzterer führt den aktuellen Ausgang.
- Ältere Routenberichte mit den früheren festen Pilotkoordinaten sind historische Evidenz. Für diese Korrektur gelten die oben genannten datenbasierten Nachfolger, keine pauschale Wiederbestätigung alter Skripte.
- Unabhängiges Review: bidirektionaler Mausausgang und falsche seitliche Wandnormalen gefunden, korrigiert und gezielt nachgeprüft. Neuer Schemaumfang (Yaw/Veranda/Fixture-Felder) ist typisiert und in den Piloten getestet; zusätzliche Fehlwertvalidierung im Register bleibt ein kleiner Folgepunkt.
- Beim letzten Pflicht-Build trat in zwischenzeitlich vorhandenem Account-Test ein separater unknown-Typzugriff auf. Nur das Ergebnis der lokalen Testabfrage wurde typisiert; drei lokale Account-Tests bestanden. Keine Accountfunktion, Migration oder Live-Datenbank geändert.

## Nächste eigenständige Schritte

1. Hotel: Empfang, Flur und Zimmer nach vorhandenen P6-Fotos; vereinfachte sichere Geschossverbindung.
2. Saloon: Galerie/Obergeschoss und Treppe ergänzen; aktive Geschosse getrennt prüfen.
3. Weitere Gebäude aus dem Register mit eigenem Boden, passenden Zugängen und wenigen wiedererkennbaren Einbauten ausbauen. Original geschlossene Gebäude vorerst mit leerem Holzboden.
4. Neue Registerfelder defensiv validieren; Coverage geplant/gebaut/geprüft pro Gebäude und Geschoss aktualisieren.
5. Vollständige Stadt-/Stockwerksabnahme erst nach diesen Lauf- und Sichtproben. H4R-47/93 und verwandte Ausbauaufträge bleiben offen.

Benutzer-Zuarbeit: aktuell keine. Vorhandene Fotos und Exporte sind für diese Schritte ausreichend; erledigte Lieferungen werden nicht erneut angefordert.


## Abschluss der technischen Prüfung und Nachführung

`npx pnpm -r build` nach allen Code-/Datenkorrekturen erfolgreich. Zusätzlich 157/157 Client-Tests und 3/3 lokale Account-Tests bestanden. Bereits vorhandener Hinweis auf große Client-Bundles bleibt; kein Buildfehler.

Linear-Abschlusskommentare an H4R-47, H4R-95, H4R-86, H4R-29, H4R-32, H4R-28 und H4R-93 erfolgreich angelegt. Bestehende übergreifende Aufgaben bleiben In Progress, da weitere Häuser/Geschosse und Gesamtstrecken noch fehlen. Keine Commit-/Push-/PR-Erstellung in diesem gemischten Arbeitsstand. Dieser Bericht und das Ledger sind zur Einsicht nach `D:/Projects/RDO-RPG/docs/planning/` gespiegelt; Runtime-Code bleibt im aktiven Restart.
