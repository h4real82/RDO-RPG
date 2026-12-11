# Valentine: Umsetzung der Map-Issue-Analyse

**Nachtrag18.10.2026:** Strahlkosten beim Saloon-Anlauf reduziert, frühere Nahtransparenz vor Wandkontakt geprüft; Kollision bleibt. [Messung, Prüfungen und offene Grenzen](../planning/Performance-Proximity-Validation-2026-10-18.md). H4R-49/32/29 bleiben In Progress. Reset und reduzierte Animation vom Benutzer bestätigt.

**Teilfortschritt H4R-32/29 am18.10.2026:** [selektive Materialtransparenz, Spielerzentrum und beidseitige Straße0059/13↔18 geprüft](../planning/Occlusion-Isolation-Validation-2026-10-18.md). Etagenansicht, volle Route und Source-Serverphysik bleiben offen; aktuelle Status aus Linear.

**Aktuell: Batch08 vollständig übernommen.** 150 Platzierungen / 25 Terrain-Tiles, 20 vollständige neue Materialpläne. Vorige147 Placements/143 Assetdateien unverändert. Drei lokale Abschnitte beidseitig mit Kollision, alle sechs Inspector-/Laufbilder gesichtet. 126 Grenzkanten gesperrt; Raster1009/1657 Treffer,648 fehlend. 64 schneidende HD-Bounds:25 integriert/39 offen (30 bekannte l_09-Namen,9 unbekannte andere Sektoren). [Batch08](../Valentine-Terrain-Batch08-2026-10-17.md). Aktiver Quellaudit `data/runtime/valentine/boundary-gap-08/source-audit/landmark-source-recovery.json`; folgende Batch06-Zahlen sind historische Vergleiche.

## Aktuell: Batch 06 übernommen

`l_09__hd_0_2_0.ydr` ist als Quell-Entity 76 integriert: 146 Placements/21 Terrain,
11 vollständige Materialpläne, beide Straßenanker mit echtem Boden und beidseitiger
lokaler Laufabschnitt bestanden. Frühere 145 Placements/141 Assetdateien unverändert.
64 schneidende Terrain-Bounds: 21 integriert/43 fehlend. Im gleichen 10-m-Raster
856/1657 Bodentreffer, 801 fehlend, alle 126 Grenzkanten beidseitig abgewiesen.
Früheres Sechserpaket mit 15 Ankern und sechs beidseitigen Laufabschnitten erneut
bestanden. Pipeline145 und Build erfolgreich, keine Browser-/Texturfehler.
[Übernahmebericht](../Valentine-Terrain-Batch06-2026-10-17.md).
Aktiver Quellaudit: `data/runtime/valentine/boundary-gap-06/source-audit/landmark-source-recovery.json`.
Der folgende Grenz- und Remediationtext beschreibt die früheren Zwischenstände.

## Aktueller Zusatz: freigegebene Ortsgrenze 17.10.2026

Die Benutzerkontur ist registriert: 126 Punkte, 5 HD-GLB-Bounds-Anker, 6 unabhängige Kontrollen, Fit-RMS 0.714 m, maximaler Kontrollfehler 2.375 m, geschätzte Bildunsicherheit ±8.286 m. Quelle und Landmarken-Assets sind gehasht, Original-TRS erhalten. Kein Rockstar-Grenzmetadatenexport, sondern Benutzerprojektkontur.

Gemeinsamer Vertrag `packages/world-contracts/src/boundary.ts` + generiertes `valentine-boundary.ts`: ganze Bewegungskapsel inklusive Radius 0.25 m; konkave Querungen und Randfälle getestet. Client `SourceTraversal` prüft die Grenze vor Terrain. Inspector: **Ortsgrenze** zeigt Cyan-Kontur und gesamten Ausschnitt, ohne Rendering außerhalb abzuschneiden.

Server: `valentine_source` verwendet ausdrücklich `three-xz-metres`, integriert nur begrenzte Bewegungsabsichten und weist absolute Positions-/Reiseversuche ab. Er ist **boundary-only**. Die normale lokale Vorschau ist weiterhin nicht mit dem Raum verbunden. `world_room` bleibt im bisherigen Pixelraum; vollständige Quellterrain-/Gebäudekollision und Zwei-Client-Abnahme sind offen. Server-NodeNext behält CommonJS-Module und native dynamische ESM-Vertragsimports; Socket-Test bestätigt die Lauffähigkeit.

64 HD-Quell-Bounds schneiden die Gesamtgrenze, 20 integriert / 44 weitere Kandidaten: 35 l_09, 4 k_09, 3 m_09, 2 l_08. Die frühere Zwei-Kandidaten-Untergrenze ist damit erweitert. Nur `l_09__hd_0_2_0.ydr` ist als weiterer Name belegt; übrige fehlende Namen bleiben `[FLAG: Data Missing]`.

Browserbeleg `data/runtime/valentine/test-artifacts/boundary/browser-report.json`: 145 Objekte, 125 Nicht-Terrain-Bounds vollständig innerhalb, 126 Kanten beide Richtungen blockiert, keine Fehler. 10-m-Raster: 1657 echte Raycasts, 820 Bodenhöhen, 837 fehlende. Raster ist keine kontinuierliche Flächen- oder Routenabnahme. Socketbeleg `server-report.json`: Bewegung serverintegriert, Randfixture stoppt vor Grenze, Client-Positions-/Reiseversuche abgewiesen. Vollständiger Original-Häuserbestand bleibt gesondert zu belegen.

Reproduktion im Restart (Pillow/numpy für Bild-Autorenschritt erforderlich):

```powershell
& "C:/Users/h4rea/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe" tools/register_valentine_boundary.py --image "D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Render Grenze/RenderGrenze.jpg"
& tools/rdo_pipeline/.venv/Scripts/python.exe tools/audit_valentine_boundary.py --raw-root D:/Projects/RDO-RPG/data/raw
npx pnpm --filter @rdo-rpg/world-contracts test
npx pnpm --filter @rdo-rpg/server build
node scripts/test-source-boundary.mjs
node scripts/e2e-valentine-boundary.mjs http://127.0.0.1:4178
npx pnpm -r build
```

Zusätzliche Prüfung: Browser-Regressionslauf nach dem Build Exit0, 145 gleiche Placements, Straßenroute0062/12↔20 beide Richtungen per Tastatur bei aktiver Kollision erreicht, lokale L34-/Zeltkontakte protokolliert, keine Fehler. Client71 und Pipeline145 bestanden; abschließendes `npx pnpm -r build` Exit0. Ein frischer unabhängiger Abschlussreview fand keine kritischen oder wichtigen Fehler. Hauptdokument, vollständige Kandidaten-Matrix und Sprint: `D:/Projects/RDO-RPG/docs/Valentine-Grenze-Umsetzung-2026-10-17.md`; Benutzer-ToDos dort unter `Valentine-Deine-ToDos-2026-10-17.md`. Die älteren Remediation-Zahlen unten sind historische Zwischenstände; unveränderte ältere Quell-/Materialbefunde gelten weiter.


Stand: 17.10.2026. Leitendes Issue: [H4R-27](https://linear.app/h4real82/issue/H4R-27). Auftrag und Analyse: `D:/Projects/RDO-RPG/docs/Valentine-Map-Issue-Analyse-2026-10-17.md`. Benutzer-Checkliste: `D:/Projects/RDO-RPG/docs/Valentine-Deine-ToDos-2026-10-17.md`.

## Ergebnis und Grenzen

**Bestätigter Umfang:** Benutzer-Referenz `D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Render Grenze/RenderGrenze.jpg` mit roter Umrandung ist die visuelle Projektgrenze. Valentine mit allen Häusern ist Spielgebiet; großer Wald bleibt dekorativ/unzugänglich. Die frühere offene Nutzerentscheidung ist erledigt. Weltpolygon und Randkollision sind noch zu registrieren/implementieren, getrennt von dekorativer Renderabdeckung. Hauszugänglichkeit mit zunächst nachrangiger Einrichtung bleibt späteres Ziel in H4R-47 (Backlog). Verbindliche Scope-Dokumentation: `D:/Projects/RDO-RPG/docs/Valentine-Kartenumfang-2026-10-17.md` und `.json`.

Die lokale Gameplay-Vorschau und der Inspector laden dieselbe separat erzeugte `verified-scene`. Nach der Terrain-Nachlieferung enthält sie **145 Platzierungen: 103 buildings, 22 roadsAndRails, 20 terrain**. Die Kategorie buildings enthält auch Quell-Details/Props; sie bedeutet nicht 103 vollständige Häuser. Die ursprüngliche `local-preview` bleibt erhalten. Die Szene ist eine nachvollziehbare HD-Exterior-Vorschau, keine vollständige RDO-Rekonstruktion und noch keine Multiplayer-Freigabe.

- Bahnhof, Kirche und weitere belegte Außenobjekte stehen mit Original-Root-Transforms in beiden Ansichten. Exakte Dubletten werden zusammengeführt, widersprüchliche Identitäten abgewiesen. Sechs Audio-Hilfsvolumen und 16 durch Quellmetadaten belegte grobe LOD-/SLOD-Roots werden ausgeschlossen. `val_03_doctor_ext_em_hd` bleibt als separates quellenbelegtes Leucht-Detail erhalten.
- Sechs Auditfälle bleiben ungelöst: vier Modelle ohne Weltplatzierung und zwei Varianten ohne belegte Aktivierung. Diese Sperre gilt auch für entsprechende Objekte im Eingangsmanifest. Aus Archetypen entstehen keine erfundenen Platzierungen.
- Originalbasis: `Three = [gameX, gameZ, -gameY]`, positive Skalierung. Der widersprüchliche positive-Y-Satz im Main-Skill wurde korrigiert. Die mit „Valentine1926“ beschriftete Karte ist keine präzise RDO-Layoutquelle; der dokumentierte Referenzkonflikt bleibt bestehen.
- Tatsächliche sichtbare Dreiecke liefern Bodenhöhe, Wandkollision und Verdeckung getrennt. Niedrige Quellböden dürfen betreten werden; Dächer, fehlendes Terrain und Böden hinter Wänden liefern keine Abkürzung. Ein Review-Regressionsfall für den Abstieg durch eine niedrige Wand wurde zuerst reproduziert und dann korrigiert.
- Inspector-Picks zeigen Quellanker, Transform, Chunk, Asset/Mesh, Materialstatus, Kollisionsrollen und Provenienz. Debug-Overlays sind von der eigentlichen Kollisionsregistrierung zu unterscheiden.
- HUD zählt **offene Referenzen**, keine vermeintlich fehlenden Gebäude. Die übernommenen 1595 offenen Basisreferenzen sind kein vollständiger Restbedarf der gesamten RDO-Welt.

## Materialpipeline

136 Modelle wurden zunächst mit Alpha-Bucket-/CPV-Metadaten neu exportiert. Ein zweiter Durchgang mit 23 Modellen ergänzt Straßen-Parameter und einen expliziten Holz-Fallback. Exportierte Dateien werden nicht still überschrieben; neue Durchgänge erhalten eigene Ausgabeverzeichnisse. Die Assemblierung priorisiert `issue-material-refined`, danach `issue-material-runtime`, danach vorhandene Ausgangs-GLBs. Vorhandene Vier-Layer-Terrain-GLBs bleiben erhalten.

Belegt aus `Sollumz_RDR/cwxml/ModRDRShaders.xml`, Commit `3e4ddd0cc4e809843e09538baf32f1014fb301aa`: Bucket 1 = Alpha, 2 = Decal, 3 = Cutout; Shader `0xe5d7af85` = CPV. Der Vorschau-Cutout-Schwellwert 0.5 ist eine explizite Vorschaukonvention. Bei Occlusion wird er relativ zur Opacity abgesenkt und anschließend wiederhergestellt; Materialtransparenz/DepthWrite werden ebenfalls restauriert.

Für die Straßen-Decals ist der Quellparameter `0x0bc0cd58` (GBuffer0/Albedo-Opacity) gleich 0. Die Vorschau schreibt dort keine Grundfarbe oder Tiefe. Die Geometrie bleibt im Inspector vorhanden. Ein vollständiger Normal-/Rauheits-Decalpass fehlt weiterhin. Ein Layer-0-Bild eines `standard_2lyr`-Materials ist als unvollständige Vorschau markiert, nicht als vollständige Rekonstruktion des Originalshaders.

**Ein tatsächlich beschaffter CC0-Ersatz:** [Poly Haven Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks), [CC0-Lizenz](https://polyhaven.com/license), 1K-Diffuse-JPG, SHA-256 `94833feda44e025a9139f7b5723ea84e4f0258d3b54939a79e1013c133085e29`. Er ersetzt ausschließlich die lokal nicht auffindbare Originaltextur `val_ew_woodplank13_ab` in `val_03_stable_ext`, unter Erhalt der Original-UVs. Originalidentität, ursprünglicher Missing-Status, Lizenz, URL und Hash stehen in den Material-Extras. `[FLAG: Data Missing]` für das Original bleibt bestehen. Dies behebt nicht sämtliche hellen Flächen des Modells; weitere Textur-/Shaderfehler sind auf den aktuellen Bildern sichtbar.

Keine generierten Ersatzgebäude, erfundenen Bäume oder frei platzierten Lichtquellen wurden eingebaut. Deren Identität/Position/Zustand bleibt anhand der Analyse zu belegen.

## Reproduzieren

Arbeitsverzeichnis: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`. Rohdaten: `D:/Projects/RDO-RPG/data/raw`. Originaldateien bleiben lokal; Ausgaben liegen ignoriert unter `data/runtime/`.

Die source-audit-Eingaben enthalten die bisherigen 149 Modellnamen sowie sieben tatsächlich nachgelieferte Terrain-Namen. Das aktuelle Audit umfasst 156 Modellnamen und 209 XML-Eingänge. Das frühere 155er-Audit bleibt erhalten. Es ist kein Exportauftrag anhand vermuteter Hash-Dateinamen. Die Assemblierung prüft Eingangs- und Ressourcen-SHA-256 vor der Promotion des Manifests und kopiert erforderliche externe Texturabhängigkeiten.

```powershell
& tools/rdo_pipeline/.venv/Scripts/python.exe -m rdo_pipeline.cli assemble-source-scene `
  --base-root data/runtime/valentine/local-preview `
  --source-audit data/runtime/valentine/boundary-gap-08/source-audit/landmark-source-recovery.json `
  --raw-root D:/Projects/RDO-RPG/data/raw `
  --runtime-root data/runtime/valentine/verified-scene `
  --material-preview-root data/runtime/valentine/issue-material-runtime `
  --material-overlay-root data/runtime/valentine/issue-material-refined `
  --terrain-preview-root data/runtime/valentine/terrain-gap-runtime-2026-10-17

npx pnpm --filter @rdo-rpg/client dev --host 127.0.0.1 --port 4178
# In einem zweiten Terminal:
node scripts/e2e-valentine-issues.mjs http://127.0.0.1:4178
node scripts/e2e-terrain-gaps.mjs http://127.0.0.1:4178
node scripts/e2e-spatial-calibration.mjs
npx pnpm --filter @rdo-rpg/client test
npx pnpm --filter @rdo-rpg/world-contracts test
# Im Verzeichnis tools/rdo_pipeline:
& .venv/Scripts/python.exe -m pytest -q
# Wieder im Repository-Root:
npx pnpm -r build
```

Vorschau: `http://127.0.0.1:4178/`, Inspector: `http://127.0.0.1:4178/?view=inspector`. Der Vite-Dev-Server stellt die lokalen Dateien bereit. Der Build allein veröffentlicht diese ignorierten Assets nicht.

Für einen erneuten Blender-Durchgang `tools/convert_models_blender.py` mit `--input-dir`, neuem `--output-dir`, expliziten `--only`-Modellnamen, `--texture-root` und optional `--fallback-textures` verwenden. `--fallback-textures` erwartet Modell → Originaltextur → `{file, sha256, license, sourceUrl}`; fehlende/uneindeutige Originaltexturen werden nicht automatisch ähnlich benannten Bildern zugeordnet. Konkrete lokale Fallback-Konfiguration: `data/runtime/valentine/issues-analysis-2026-10-17/material-fallbacks.json`.

## Prüfartefakte

- `data/runtime/valentine/verified-scene/{rdo_world_manifest,scene-report,provenance,missing-models}.json`: identische Quelle beider Ansichten, jede Placement-Herkunft, Ausschlüsse, Hashes und offene Fälle.
- `data/runtime/valentine/issues-analysis-2026-10-17/raw-inventory.json`: aktuelle 4982 Dateien einschließlich CC0-Dateien und zwölf neuen Terrain-Exportdateien; Größen, Formate, relativer Quellpfad und SHA-256. Darunter 844 Modelle, 17 Kollisionen, 830 Ressourcenfragmente, 110 YMAP, 96 YTYP, 3059 Texturen, 26 explizit unklassifizierte Dateien.
- `.../model-source-comparison.json`: `data/raw/models` gegen Batch-01 anhand der Modellnamen und tatsächlichen Dateipfade: 291 Namen in beiden Beständen, 240 nur im alten Modelleingang, vier nur in Batch-01. Unterschiedliche Exportformate werden nicht als byteidentische Ressourcen behauptet; für die endgültige Zuordnung gelten die Rohdatei-Hashes im jeweiligen Quellaudit.
- `.../terrain-expanded-audit/landmark-source-recovery.json`: 151 Modelle mit Root-Platzierung, vier nur als Archetyp. Original-LOD, Entity-Index und Transformwerte bleiben prüfbar; das frühere full-scene-audit bleibt erhalten.
- `.../terrain-gap-report.json`: Bounds-/Ankerabdeckung der Original-Terrain-Entities; keine behauptete Navmesh- oder Dreiecksabdeckung.
- `.../material-reexport.log` und `final-*-tests.log`, `final-build.log`: echte Konvertierung und Prüfungen. Unter anderem Bahnhof und Kirche sind vom unveränderten `.ydr.full` bis zum gehashten GLB nachvollziehbar.
- `data/runtime/valentine/test-artifacts/issues-remediation/final-browser-acceptance.json` und zugehörige PNGs: Desktop/Mobil, gemeinsame Placement-IDs/Positionen, Determinanten, beide Richtungen einer begrenzten Quell-Straßenroute und lokale Kontaktfälle. Ein Teleport setzt ausschließlich den jeweiligen Startpunkt; die gemessenen Wege nutzen Tastaturbewegung bei aktiver Kollision. Das ist kein vollständiger Bahnhof–Saloon–Kirche-Rundweg.
- `data/runtime/valentine/test-artifacts/spatial-calibration/`: bestehende räumliche Prüfansichten. Positive Determinanten allein beweisen weder lesbare Schrift noch die finale Media-Registrierung.

## Nächster Sprint und offene Gates

| Priorität / Issue | Nächster konkreter Schritt | Noch notwendige Abnahme |
| --- | --- | --- |
| P0 · H4R-28 | Sechs angeforderte Terrain-Entities erledigt; weitere Abdeckung anhand gewünschtem Umfang priorisieren | 20 sichtbare HD-Tiles, sechs neue lokal geprüft. Zwei zusätzliche Kandidaten unter Straßen-/Detailankern und vollständiger Korridor noch offen. |
| P0 · H4R-29 | Neue Quellgeometrie und Laufbarkeit mit dem autoritativen Server auf denselben metrischen Raum bringen | Der bisherige Server verwendet Legacy-Pixel-AABBs. Die lokale Preview belegt keine Client-/Server-Parität. |
| P1 · H4R-27 | Restliche fehlende Texturen und nicht unterstützte Normal-/Dirt-/Tint-/Mehrschichtshader gezielt vervollständigen | Gleiche Referenzkamera ohne Debug/Occlusion; sichtbare helle Materialfehler noch vorhanden. |
| P1 · H4R-25 | Asymmetrische Schrift/Fassade und Collider an mindestens drei nicht kollinearen Originalankern registrieren | Sichtbarer Schriftvergleich plus numerische Positions-/Rotations-/Maßstabsabweichung. Kein globales Spiegeln. |
| P1 · H4R-30 | Ganze belegte Kernroute plus Zelt/Auktionshof in beiden Richtungen laufen | Keine Blockade/Höhenlücke; vollständige Route ist durch den begrenzten Straßentest nicht freigegeben. |
| P1 · H4R-31 | Dach-/Fassadenflächen an allen geladenen Gebäuden belastbar zuordnen und Überhänge messen | Maximal 0.5 Einheiten; mangels semantischer Flächenzuordnung noch keine globale Messbehauptung. Kein pauschales Skalieren der Originalgebäude. |
| P1 · H4R-32 | Neue Alpha-/Cutout-Materialien in bewegten realen Verdeckungsszenen abnehmen | Stufenlos zu 0.15, depthWrite=false, Rückkehr und gemeinsam genutzte Materialien; Regressionstests ersetzen nicht die gesamte Sichtabnahme. |
| P2 · H4R-27 | Unklare Labels, RDO-Bauzustände, Friedhof/Masten/Vegetation anhand User-Intake zuordnen | Identität, Transform und aktiver Zustand belegt; sonst `[FLAG: Data Missing]`. |

Die technischen Änderungen sind lokal prüfbar und uncommittet im genannten Restart-Branch. Kein Upload, Deployment, DB-Eingriff oder Push wurde durchgeführt. Unabhängiger Reviewer: zwei aktuelle Fehler sowie ein defensiver Variantenfehler gefunden und jeweils mit zuerst fehlgeschlagenem Regressionstest korrigiert. Vollständige Map-, Dach-, Routen- und Multiplayer-Abnahme bleibt getrennt vom erfolgreichen Build.

## Frische Validierung 17.10.2026

**Nachtrag zur Sechser-Nachlieferung:** sechs tatsächliche Originaldateinamen exakt an Quellhash/Entity gebunden; sechs GLBs und60Terrain-Materialeinträge mit vorhandenen Texturen integriert. 145Placement-Szene/20Terrain,15zuvorfehlendeAnker mit tatsächlichem Bodentreffer,6lokaleWASD-Strecken in beiden Richtungen bestanden,keineBrowser-/HTTP-/Texturfehler. Vorherige14Terrain-GLBs byteidentisch,6Raw-Hashes unverändert. Pipeline142/142; Schachtelung des Terrain-Eingangspfads mit Regressionstest abgesichert. Aktuelle Raw-Inventur4982Dateien(844Modelle,830Ressourcenfragmente;übrigeKategorienunverändert). Neues vollständiges Audit155Modelle; frühere149er-Daten bleiben als Historie erhalten. Zwei zusätzliche Bounds-Kandidaten unter Straßen-/Detailankern separat dokumentiert. Details: `D:/Projects/RDO-RPG/docs/Valentine-Terrain-Nachlieferung-2026-10-17.md`. Die folgenden Zahlen beschreiben die vorherige139er-Abnahme.

- `npx pnpm -r build`: Exit 0; bestehende Warnungen zu Vite-CJS und Bundlegröße.
- Client: 70/70 Tests. Pipeline: 139/139 Tests. World-Contracts: 11/11 Vitest plus 2/2 Node-Checks.
- `validate-valentine --runtime-root data/runtime/valentine/verified-scene`: Exit 0.
- `e2e-valentine-issues.mjs`: Exit 0; 139 identische Placement-IDs/Positionen in beiden Ansichten, 139 positive Determinanten, keine HTTP-/Konsolen-/Ladefehler. Quelltrace `valentine:road:0062`, Indizes 12→20 und 20→12 vollständig per Tastatur erreicht, Kollision an/Noclip aus. Höhen am Anfang/Ende etwa 111.72/115.33.
- Lokale Kontaktprobe L34: Bewegung nach Süden/Osten möglich, Nord/Westkontakt trifft benannte `val_saloon2`-Quellmeshes. Zeltanker: Bewegung nach Süden/Westen möglich, Nord/Ostkontakt trifft `val_07_magiclantern_ext`. Das belegt lokale Bewegung und benannte Wandkontakte; keine vollständige Tür-/Rampenabnahme.
- Desktop- und Mobilbilder visuell geprüft: UI erreichbar, Kartenlücken und weitere helle Materialfehler bleiben sichtbar. Mobil belegt hier Layout/Rendering, keine vollständige Touch-Steuerung.
