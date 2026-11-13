# Texturierte Innenausstattung aus Originalquellen

Benutzerziel18.10.2026: Innenausstattung im gleichen texturierten Grafikstil wie die importierten Mapgebäude. Einfache Geometrie bleibt erlaubt; die bisherige flächige Blockoptik ist keine visuelle Abnahme. Der erste konkrete Austausch ist Smithfield’s Theke. Weitere Originalmöbel sind noch nicht als vollständig übernommen auszugeben.

## Eingebauter Stand

| Element | Quelle | Umsetzung und Grenze |
|---|---|---|
| Geschwungene Theke und Rückbuffet | `D:/Projects/RDO-RPG/data/raw/models/val_sal_main_shell_ydr/val_sal_main_shell.ydr.full` | Belegten Bereich der Raumhülle als eigenständiges GLB extrahiert; echte Modellkonturen, Original-UV0 und beide Original-Albedos erhalten. Auswahl/Skalierung/Platzierung sind bewusste Spieladaption. |
| Thekenmaterialien | `val_cs_salwoodtrim02_ab.png`, `val_cs_salwoodtrim03_ab.png` | Im GLB enthalten; SHA256 stimmt bytegenau mit lokalen Original-PNGs überein. |
| Holzboden | `val_fl_salwood01_ab.png` | Originaltextur auf eigener spielbarer Bodenfläche; eigenes UV-Tiling, kein Original-Footprint behauptet. Synthetische Plankenseams in dieser Ansicht ausgeblendet. |
| Wandtapete | `val_salwallpaper01_ab.png` | Originaltextur auf eigenen oberen Cutaway-Wandflächen. Halbe Transparenz hinten, kameraseitiges Fade bis0,15 weiter aktiv. |
| Möbelholz/Wandvertäfelung | `val_cs_salwoodtrim00_ab.png` | Originaltextur auf eigener vereinfachter Tisch-/Stuhl-/Klaviergeometrie. Weißer Materialfaktor erhält den Texturcharakter ohne zusätzliche Braun-Multiplikation. |
| Wandbilder | `val_cs_salpaintings08_ab.png` | Eigene einfache Rahmen mit ausdrücklich selbst gewähltem UV-Ausschnitt des Originalatlas. Ein extrahierter Original-Bildverbund wurde nach Sichtprüfung nicht eingebaut; seine Probe-GLBs sind keine verfügbaren Runtime-Möbel. |
| Teppich | `new_cs_gala_rug08_ab.png` | Vorhandenes Originalbild auf eigener Teppichfläche, keine geometrische Originalzuordnung behauptet. |
| Tische und Stühle | Originalmesh `[FLAG: Data Missing]` | Eigengeometrie mit Originalholztextur, ein runder Filzspieltisch und ein rechteckiger Holztisch; Holzsitze nach P5-Fotos. Das ist noch kein Originalmodell-Austausch. |
| Klavier | Originalmesh `[FLAG: Data Missing]` | Eigengeometrie mit Originalholztextur, Tasten und Bank. Originalmesh-/Archivzuordnung weiterhin offen. |

Die Referenzbilder `RDR2_R1vpih4Z4M.jpg` und `RDR2_P64uEwCA1U.jpg` aus P5 zeigen die geschwungene Theke mit Rückbuffet, dunkles Holz, gealterte Tapeten, rechteckige und runde Tische, Holzstühle, Klavier und Wandbilder. Der Nachtzeitpunkt wurde nicht als Vorgabe für dauernd zu dunkle Spielbeleuchtung übernommen.

## Reproduzierbare Pipeline

1. Original-YDR read-only durch vorhandenen Blender-Konverter mit exaktem Materialbinding in ein separates Source-GLB exportieren. Blender3.2.2/RedDeadBlend2; eigener Zwischenordner `data/runtime/valentine/interior-originals/source-glb/`.
2. `visuals/bar-region.json` wählt den belegten Thekenbereich im entdrehten Raumrahmen und die beiden tatsächlichen Holzmaterialien. Unnötige Hüllen-/Fensterteile werden ausgespart. Keine Ressourcenbezeichnung aus einem Hash erraten.
3. `scripts/prepare-interior-assets.mjs` extrahiert vorhandene Dreiecke, erhält UV0, normalisiert Pivot/Orientierung und entfernt nur Vorschauattribute ohne Materialverbrauch. Gemeinsam genutzte Accessors werden einmal transformiert. Nicht gebackene Node-Transforms und leere Auswahl werden abgelehnt.
4. glTF Transform versucht konservative Vereinfachung; Original-Albedo-Bytes werden vorher/nachher per Hash geprüft. [Die offizielle simplify-Dokumentation](https://gltf-transform.dev/modules/functions/functions/simplify) erklärt, dass Fehlergrenze und Topologie das erreichbare Verhältnis begrenzen. Ein gewünschter Zielwert ist kein nachgewiesener Reduktionswert.
5. Aktuell: Raumhülle16800 Dreiecke → Thekenauswahl4882 Dreiecke. Unter der konservativen Fehlergrenze bleibt die Theke bei4882; keine zusätzliche prozentuale Polygonreduktion behauptet. Die Auswahl ist726852 Bytes groß. Nur dieser Ausschnitt wird als `bar-v3.glb` eingebaut; Probe-v1/v2/v4 und picture-v1 sind nicht konfiguriert (v4 ist zu v3 bytegleich).
6. `RoomAppearance` installiert das Quellmodell erst nach erfolgreichem Laden; dann werden die beiden bisherigen Theken-Platzhalter verborgen. Physik bleibt bei der einfachen separaten Kollisionshülle. Die Breite des Hüllenblocks ist auf die neue sichtbare Theke abgestimmt; der freie Hauptlaufweg bleibt erhalten.
7. Texturen/Modelle gehören einer freigebbaren Appearance-Lease. Bei Abbruch/Sessionende erst Dekor lösen, dann Raumgeometrie freigeben. Fehlende Quelldateien behalten eine spielbare Ersatzdarstellung und werden diagnostisch gemeldet. Das Register lehnt ungültige Pfade und negative Modellgrößen vor dem Laden ab.

Runtime-Datei: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG/data/runtime/valentine/verified-scene/interiors/smithfields-saloon/bar-v3.glb`.
Quellen-/Hashregister: `data/reference/valentine/buildings/smithfields-saloon/visuals/source-manifest.json`. Die YDR-Summe stimmt mit dem früheren Innenraum-Audit überein; Rohdaten sind unverändert. Fünf separat bereitgestellte PNGs und beide eingebetteten Theken-Albedos stimmen bytegenau mit lokalen Originalen überein. Archivpfad der bereits gelieferten YDR bleibt `[FLAG: Data Missing]`; deshalb kein neuer Exportauftrag.

## Prüfung und verbleibende Arbeit

- 160 Client-Tests in43 Dateien und3 Node-Pipeline-Tests bestanden, Pflicht-Build erfolgreich.
- Eigenes RED→GREEN für Material-/Modellaustausch/Fallback/Dispose, unerlaubte Pfade/Größen und mehrfach genutzte Vertexdaten.
- Frischer unabhängiger Code-Review: keine P1/P2-Funde; Ressourcenfreigabe, Quelltrennung, Textur-/Modellhashes und Pflicht-Build bestätigt. Visuelle Abnahme ist damit nicht ersetzt.
- Saloon-Browserprüfung erweitert: geladenes Originalthekenmodell, texturierte Flächen und keine fehlenden visuellen Dateien ausdrücklich prüfen; zusätzlich drei Zugänge, Verandahöhe, Ein-/Austritt, Darts-Nähe/Wurf, Rotation und Hochformat.
- Lifecycle-Probe: Laden eines Originalmodells abbrechen und neue Sitzung starten, verspätete alte Antwort freigeben; danach genau ein Canvas/Runtime und Originaltheke in neuer Sitzung, anschließend sauber beenden. Der erste Test hielt die gemeinsame Three-Dateianfrage bis nach dem erwarteten Neustartabschluss zurück; wegen zusammengefasster gleicher URLs konnte das nicht funktionieren. Prüfablauf entsprechend korrigiert, keine Produktänderung daraus abgeleitet.
- Produktion weiterhin ohne DEV-API; nativen Kontextmenüschutz, Fortsetzen und Hochformat erneut prüfen.
- Bilder/JSON lokal unter `data/runtime/valentine/test-artifacts/porch-revision/`, `interior-originals-lifecycle/` und `porch-menu-production/`.

RDR2-Materialparität ist nicht vollständig: Diese Stufe erhält originale Albedos/UVs und native Konturen der Theke, rekonstruiert aber nicht alle RDR2-Shaderkanäle/Beleuchtungsfunktionen. Weitere Originalmodelle für Stühle, Tische und Klavier fehlen als belegte lokale Meshzuordnung. H4R-47 bleibt deshalb visuell und hinsichtlich weiterer Gebäude/Geschosse offen.

## Benutzer-Zuarbeit

Für den eingebauten Theken-/Materialschritt ist keine neue Lieferung nötig. Die vorhandenen Originalmodelle/Texturen wurden wiederverwendet.

Falls Originalstühle/-tische/-klavier im nächsten Schritt identifiziert werden sollen, ist zunächst nur ein Identifikationsnachweis sinnvoll: OpenIV-Modellansicht des jeweiligen tatsächlich passenden Objekts mit sichtbarem Originaldateinamen, vollständigem Archivpfad und zugehörigem Texturverzeichnis. Es gibt dafür noch keinen verifizierten Dateinamen-/Archivpfad-Exportauftrag. Kein Export auf Verdacht und keine erneute Anforderung bereits gelieferter Dateien. Nach eindeutiger Zuordnung kann ein kleiner Batch mit angelegtem Zielordner und erwarteten Dateien folgen.


## Abschließende Browserbelege

- `porch-revision/report.json`: bestanden, `2026-10-18T19:14:03.439Z`, keine Browserfehler.
- `interior-originals-lifecycle/report.json`: bestanden, `2026-10-18T19:12:48.534Z`, keine Browserfehler.
- `porch-menu-production/report.json`: bestanden, `2026-10-18T19:16:04.399Z`, keine Browserfehler.

H4R-47 und H4R-93 mit Ergebnis/Evidenz nachgetragen; beide bleiben mit den genannten offenen Originalmöbel-/Gebäudeaufgaben in Bearbeitung. Kein Commit/Push/PR und keine binären Originalmodelle oder Texturen in Git aufgenommen.
