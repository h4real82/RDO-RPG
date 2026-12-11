# Selektive Gebäudetransparenz und Straßenprüfung

Stand 18.10.2026, Europe/Berlin. Teilfortschritt für [H4R-32](https://linear.app/h4real82/issue/H4R-32) und [H4R-29](https://linear.app/h4real82/issue/H4R-29); beide bleiben **In Progress**. Aktiver Code im Restart `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`, Branch `codex/rdo-restart-foundation`. Main erhält Dokumentation. Normale lokale Vorschau: [Valentine öffnen](http://127.0.0.1:4180/) und neu laden.

## Befunde und Umsetzung

| Issue / Asset | Location / Tile | Known Source / Asset-Name | Priority | Implementierungsschritt |
| --- | --- | --- | --- | --- |
| Fremde Gebäudeteile werden mit transparent | Materialwiederverwendung innerhalb einer Placement-Lease | ModelAssetCache; in Original-GLB-Metadaten an7 Platzierungen/3 Assetdateien belegt, darunter `val_03_saloon_ext.glb`, HD geometry15/16, Materialindex6 | P1 | Klone und deren Lebenszyklus je Mesh/Materialslot isolieren. Texturen/Geometrie weiter teilen. Synthetischer Dach-/Bodenfall zuvor reproduziert. |
| Alle Materialgruppen verblassen bei einem Treffer | Multi-Material-Mesh | OcclusionController, tatsächlicher `face.materialIndex` | P1 | Nur getroffenes physisches Material faden; Decal-/Schattenrollen am tatsächlichen Material prüfen. |
| Sichtprüfung zielt unter die sichtbare Figur | Kamera → Spieler, Fußpunkt gegenüber Markerzentrum | ValentineRuntime, vorhandener Kugelmarker Radius0.4 | P1 | Sichtstrahl zum gerenderten Zentrum Y+0.4; ein gemeinsamer Radius steuert Marker und Sichtprüfung. Dünne Testwand verdeckt Zentrum bei freiem Fußstrahl. Keine Geschosshöhe daraus ableiten. |
| Falsche Meldung fehlenden Terrains im alten Laufprüfer | `valentine:road:0059`, Punkte13↔18 | e2e-route-check, TerrainGround-Schritt-/Fallfenster | P1 | Teststart Y−999 durch gemessene Bodenhöhe nach Chunk-Vorbereitung ersetzen. Danach in beiden Richtungen mit bestehender Kollision bestanden. Keine Terrainlücke aus dem alten Prüferfehler behauptet. |
| Eigene Etage / vollständige Nahsicht | Mehrgeschossige Quellhäuser | Verifiziertes Exterior-Mesh-zu-Geschoss-Mapping fehlt: [FLAG: Data Missing] | P1 | Gesonderte Source-/Raumzuordnung und Silhouetten-/Näheabnahme in H4R-32/47. Keine globale Y-Abschneidung oder geratenen Innenböden. |

## Frische Evidenz

- **101/101 Clienttests,23 Dateien.** Drei Material-REDs beobachtet: fremdes Material opacity0.150002 statt1; ungetroffener Slot opacity0.150002 statt1; Decaltreffer ändert fremde Wand auf0.7025. Danach GREEN. Zusätzlicher Körperzentrum-Test: echte dünne Wand wurde vom Fußstrahl verfehlt, korrigierter Strahl trifft; vollständiger Strahl und ferne Objekte weiter geprüft.
- **Drei reale Quellmodelle**, jeweils tatsächlicher HD-Dreieckspunkt mit Original-Placement, normaler Runtime-Fade und anschließende Freigabe. Keine hinzugefügten Testmeshes in der Spielszene und keine Modellverschiebung. Referenzkameras sind Diagnoseansichten, keine neuen begehbaren Standorte.
- **565 unabhängige sichtbare Materialslots** in der Startnachbarschaft, keine geteilten Material-IDs. Saloon:3 gefadete/15 ungetroffene Slots; Bahnhof:2/11; Kirche:4/7. Gefadete Slots erreichen0.15 bei depthWrite=false. Ungetroffene sowie restaurierte opacity/transparent/depthWrite/alphaTest gegen einen unabhängigen Vorher-Snapshot geprüft. Faded-/Restorebilder gesichtet.
- `valentine:road:0059/13→18` und `18→13` per Tastatur erreicht, Fehlerliste leer, Laufkollision unverändert. Dieser Abschnitt allein ist keine vollständige Kernroute.
- Recovery-Regressionsprobe:2 Fälle bestanden, kein unerwarteter Fehler. Produktions-Shell:3 Start-/Leave-Zyklen einschließlich tatsächlichem Straßen-Reset bestanden; DEV-API bleibt ausgeschlossen.
- Unabhängiger Code-Review des Material-Isolationsfixes fand keinen P1/P2-Produktfehler; die zusätzliche Strahlkorrektur wurde anschließend mit26 gezielten Tests und Build unabhängig verifiziert. Eine schwache E2E-Assertion wurde als relevante Evidenzlücke behandelt und durch den unabhängigen Vorher-Snapshot ersetzt. Keine zurückgestellten Review-Minors.
- Pflicht-Builds in Restart und Main erfolgreich; bestehende CJS-/Bundlegrößenwarnungen. Keine neue Abhängigkeit.

Rohberichte im Restart unter `data/runtime/valentine/test-artifacts/occlusion-isolation/final-report.json`, `road-recovery/occlusion-final-report.json`, `frontier-shell/occlusion-final-report.json`. Straßenberichte und Vorher-/Diffpaket im lokalen ignorierten Planarbeitsbereich `.superpowers/sdd/2026-10-18-occlusion-isolation/`. [Gehashter Evidenzindex](evidence/occlusion-isolation-2026-10-18.json).

## Abgrenzung und nächste Aufgaben

Vollständige Spielernahsicht/Silhouettenabdeckung, Kameradrehung, verifizierte Geschoss-/Raumsicht und die gesamte Laufroute sind weiterhin offen. Die drei Material-/Strahlkorrekturen lösen weder alle Benutzer-Festhäng-Stellen noch fehlende Innenraumquellen. Originalplatzierungen, Gelände und Bewegungskollision bleiben unverändert:150 Platzierungen/25 Terrain-Tiles, Manifest-SHA256 `4823c2651fb5715573fa3582807734f07abf36186113731a77a99cc7def43be8`.

1. H4R-32/47: belegte Geschoss-/Raumgruppen und reale weitere Verdeckungssituationen untersuchen; keine Etagen aus Fassadenhöhen erraten.
2. H4R-29/28/30: weitere tatsächliche Straßenabschnitte und Festhäng-Stellen abnehmen, fehlende Terrainquellen gezielt zuordnen, Source-Serverkollision gesondert integrieren.
3. H4R-86: Mausgesten/Kamera und erreichbare Klickwege; E bleibt bis zur Konfliktlösung Interaktion.
4. Danach bestehender Fahrplan: Identität/Persistenz/private Lobby vor persistentem Coin-Poker. Keine Wallet-/Medien-/Mehrspielerfunktion in diesem Schritt.

Die Entscheidung für eine eigene Sichtprüfung folgt dem tatsächlich gerenderten Marker, nicht geratenen humanoiden Maßen. Arbeitsstand und Evidenz bleiben im vorhandenen Restart; eine spätere selektive Integration ist separat zu prüfen. Kein Commit, Push, Upload oder Live-Schemaeingriff.

Aktuell keine Pflichtlieferung und kein neuer OpenIV-Export. [Deine exakten optionalen Nebenaufgaben](../Valentine-Nebenaufgaben-2026-10-17.md).

