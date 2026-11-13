# Frühere Nahtransparenz und gemessene Strahlkosten – 18.10.2026

**Teilfortschritt H4R-49/32/29 im aktiven Restart:** Beim gemessenen Saloon-Anlauf fällt die alte Dreiecksprüfung als dominanter JavaScript-Hotspot weg. Reale nahe Dach-/Wandmaterialien werden bereits vor Wandkontakt transparent. Echte Hindernisse bleiben aktiv. Allgemeine Ruckelfreiheit, alle Hauszugänge und Geschosse sind damit noch nicht abgenommen.

## Befund und Änderung

| Issue / Asset | Location / Tile | Known Source / Asset-Name | Priority | Implementierungsschritt |
| --- | --- | --- | --- | --- |
| Hohe Strahlkosten beim Laufen | Gemessener Anlauf vom Quellspawn zum Saloon | Tatsächliche Runtime-CPU-Profile; statische GLB-Geometrie | P1 | Indirekten BVH pro geteilter Geometrie aufbauen; vorhandene Raycasts beschleunigen. Originalattribute, Indexreihenfolge, Materialgruppen und TRS erhalten. |
| Transparenz setzt erst nach blockierter Annäherung ein | Saloon; `valentine:7cbd24eb143b9ee6` | `models/valentine/val_03_saloon_ext.glb`, `geometry7__model0__lod_hi__0val_03_saloon_ext` | P1 | Nähe bis1.5m durch echte Mesh-Treffer prüfen, acht Richtungen in0.4/1.4m Höhe. Kein AABB-Fade und keine Kollisionsabschaltung. |
| Bildratenabhängiger Fade / unnötige Shaderinvalidierung | OcclusionController | Vorhandene Runtime-Materialslots | P1 | Zeitabhängiger Fade auf0.15/depthWrite=false; Originalzustand vollständig restaurieren. Shaderprogramm nur bei nötigem Moduswechsel invalidieren. |
| Verborgene LODs werden trotzdem durchsucht | Quellmodell-Nachbarschaft | Sichtbare höchste Drawable-LODs | P1 | Nur sichtbare physische Meshes raycasten. Decals/Shadow-Helfer ausgeschlossen. |
| L17 präzisiert | Vermutlich Wegegabelung zwischen Viehgehegen an Gleisen und Stallungen/Viehhandel | Benutzerbeschreibung; exaktes Quellmesh/Transform `[FLAG: Data Missing]` | P2 | Bestehende Auktionshof-Platzierungen und Wege abgleichen, keine geratenen Flächen. Kein Exportauftrag. |
| Originaler Stitch-Shader fehlt | Gewähltes Hauptmenü | `{{DATA:ANIMATION:ANIMATION_35}}`: Ressource/Custom-Element-Definition `[FLAG: Data Missing]` | P2 | Fragment erhalten; vollständigen aktualisierten Export oder aufgelösten src+Definition übernehmen, sobald vorhanden. Aktueller offizieller Screen-Export enthält diesen Shader nicht. |

Die blockierende Saloon-Fläche ist ein tatsächliches physisches Quellmesh. Ihre genaue Bedeutung als Wand/Treppen-/Fassadenteil wurde nicht unabhängig aus Archivmetadaten bestimmt; sie wird nicht als unsichtbare Hilfswand ausgegeben. Keine Änderung an SourceTraversal/VisibleMeshCollision oder an der Map-Geometrie.

## Messung und Grenzen

Gleicher DEV-Start,1440×900,DPR1, fünf Sekunden Leerlauf und fünf Sekunden W-Anlauf, CDP-Sampling1000µs. Browserrenderer: **ANGLE / SwiftShader (Software-Grafik)**. Ein Vorher-/Nachherlauf ist eine Diagnose, kein reproduzierbarer Gaming-PC-Benchmark.

| Fall | Vorher Median / p95 Frameintervall | Finale Fassung Median / p95 |
| --- | --- | --- |
| Leerlauf |233.3 /250.0ms (24 Intervalle)|249.9 /266.7ms (23 Intervalle)|
| Saloon-Anlauf |383.3 /400.0ms (18 Intervalle)|250.0 /283.4ms (23 Intervalle)|

Summierte Selbstzeit der vier zuvor auffälligen Funktionen `_computeIntersections/intersectTriangle/getVertexPosition/fromBufferAttribute` beim Anlauf: **1233.914ms →2.824ms**; gesamte gemessene Sampling-Zeit5866.083ms →5690.552ms. Das ist die Summe genau dieser Funktionsnamen, weder gesamte Raycastzeit noch GPU-Zeit. Die neue BVH-Suche hat eigene Kosten. Software-Grafik dominiert weiter; Leerlauf wurde nicht schneller. Keine zugesagte Gesamt-FPS, kein genereller Ruckelfreiheitsnachweis.

Rohprofile und Messwerkzeug lokal unter `.superpowers/diagnostics/feedback-2026-10-18/`: `before/`, Zwischenstände `accelerated/`, `final/`, exakte letzte Codefassung `release/`. Jeder Lauf enthält report.json, CPU-Profile und Bilder. Keine Profilinstrumentierung im Produktionsloop.

Neue gepinnte MIT-Abhängigkeit: `three-mesh-bvh@0.9.16`; deklarierter Three-Peer>=0.159, installiert0.186.1. [Primärquelle und Index-/Gruppenregeln](https://github.com/gkjohnson/three-mesh-bvh/tree/v0.9.16). Statische geeignete Meshes erhalten instanzeigene Raycasts; Skinned/Instanced/Morph/custom Raycasts und einzelne Materialien mit Gruppen bleiben beim Original. Ein Regressionstest reproduziert die unterschiedliche Gruppeninterpretation und sichert diesen Fallback ab. Keine globale Three-Prototypänderung. Cache gibt die geteilte Geometrie samt Index erst nach letzter Lease frei.

Client-Hauptbundle nach Ergänzung791.43KB /208.40KB gzip, zuvor ungefähr722KB /187KB gzip. Größere Codebasis ist ein messbarer Preis dieser Beschleunigung; keine Kompressions- oder Asset-Einsparung behauptet.

## Frische Prüfungen

- 110/110 Clienttests in24 Dateien bestanden. Beobachtete REDs für Nähe, Hidden-LOD-Raycasts,30/60Hz-Fadegleichheit, Programmversion und ungültiges Delta; zusätzlicher RED/GREEN-Fall für Single-Material-Partialgruppen. Echte Treffer, Face-/Materialindex, Drawrange, nicht-indexierte Geometrie, Quellarray-Identität, Wiederverwendung und Dispose geprüft.
- Reale Saloon-Nahprobe: Material des zuvor blockierenden Meshes schon auf0.15; zusätzlicher0.1m-Schritt bleibt erlaubt. Weiteres W-Laufen stoppt weiterhin an derselben Quellgeometrie. Rückkehr zum Spawn restauriert Materialzustände. Drei Bilder gesichtet.
- Saloon/Bahnhof/Kirche:3/3 echte HD-Quellmodellproben mit565 unabhängigen Materialslots, keine Aliase. Gezielt gefadete Slots3/2/4; ungetroffene15/11/7. Fade/Restore von opacity/transparent/depthWrite/alphaTest gegen unabhängigen Vorher-Snapshot geprüft. Drei Faded-Bilder gesichtet.
- Straßenrücksetzung:2/2 frische Fälle bestanden, einschließlich erneutem tatsächlichen Laufen.
- Normale Produktionsvorschau:3 Start-/Leave-Zyklen und tatsächlicher Reset bestanden; keine DEV-Steuerung enthalten.
- Unabhängige frische Codeprüfung des isolierten Acht-Dateien-Diffs: keine blockierenden P1/P2-Befunde. Verbleibende Kosten:17 Broad-Phase-Durchläufe je Frame und wiederholte Traversierung naher Teilbäume; Vollprofil dokumentiert statt Kostenfreiheit zu behaupten.

## Erhaltene Quellen und nächste Schritte

Manifest150 Platzierungen/25 Terrain-Tiles unverändert, SHA256 `4823c2651fb5715573fa3582807734f07abf36186113731a77a99cc7def43be8`. Original-Appfeedback unverändert, SHA256 `956e1098d1929d2b354140bca01fa52b459fc16e0fbac307bfd36ba738280f90`.

1. H4R-49: Hardware-/Drawcall-/Ladezeitbaseline und geeignete Assetkopien weiter untersuchen. Gemessene CPU-Verbesserung ersetzt diese volle Abnahme nicht.
2. H4R-32/47: weitere Verdeckungsfälle, Kameradrehung und belegte Raum-/Geschossgruppen prüfen. Keine geratenen Etagen oder globale Y-Schnitte.
3. H4R-29: restliche Kernroute und autoritative Server-/Terrainkollision abnehmen. Transparenz ist kein Hauszugang.
4. L17-Suchbereich mit bestehenden Quellen klären; neue Exporte nur bei belegtem Originalnamen gezielt anfordern.
5. Spätere App-Folgeaufträge im bestehenden Fahrplan: Steuerung, Identität/Persistenz/private Session vor persistentem Coin-Poker; Bar/Musik und Kino danach.

H4R-49/32/29 bleiben **In Progress**. Benutzerbestätigungen für Reset und reduzierte Animation sind bei H4R-84/85 dokumentiert. Main erhält Dokumentation, Runtime bleibt im vorhandenen Restart. Kein Commit, Push, Upload oder Live-Schemaeingriff.

[Deine genauen optionalen Nebenaufgaben](../Valentine-Nebenaufgaben-2026-10-17.md). Aktuell keine Pflichtlieferung.


## Abschlussprüfungen

Straßenabschnitt `valentine:road:0059` frisch per Tastatur in beiden Richtungen bestanden:13→18 erreicht18,18→13 erreicht13, jeweils leere Fehlerliste. Nur dieser Abschnitt ist abgenommen.

Unabhängig erneut ausgeführt: **110/110 Clienttests (24 Dateien), Exit0**, anschließend **`npx pnpm -r build`, Exit0 im Restart**. Main-Pflicht-Build ebenfalls Exit0. Bekannte CJS-/Bundlegrößenwarnungen bleiben; Main enthält eine andere Runtime und erhält hier nur Dokumentation. Die Produktionsprüfung lief vor dem unabhängigen identischen Wiederholungsbuild, ohne zwischenzeitliche Codeänderung.

[Gehashter Evidenzindex](evidence/performance-proximity-2026-10-18.json) verweist auf lokale Rohberichte, Bilder, CPU-Profile und unabhängige Prüfprotokolle. Unabhängiger Reviewer fand keine blockierenden P1/P2-Befunde; repräsentative Paritätstests sind keine Garantie für jede mögliche Fremdgeometrie.
