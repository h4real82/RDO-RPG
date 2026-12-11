# Valentine: achte Terrainnachlieferung übernommen

**Historischer Batch07-Stand:** Die unten als nächste Dateien genannten drei Exporte sind inzwischen vollständig als [Batch08](Valentine-Terrain-Batch08-2026-10-17.md) übernommen. Nicht erneut exportieren. Aktuell 150 Platzierungen / 25 Terrain; die folgenden 147/22-Zahlen dokumentieren den damaligen Vergleich.

Stand 17.10.2026 · [H4R-28](https://linear.app/h4real82/issue/H4R-28), Quellenabgleich [H4R-27](https://linear.app/h4real82/issue/H4R-27). **`l_09__hd_0_3_-1.ydr` ist integriert und lokal geprüft. Nicht erneut exportieren.** Dieser Stand ersetzt die frühere Unbekannt-Markierung für Lookup `0xa8150e5f`.

## Quelle und erhaltene Daten

| Merkmal | Wert |
| --- | --- |
| Archivbeleg | Zwei neue vollständige Benutzeransichten: `levels_5.rpf > levels > rdr3 > terrain > jklm_07_10 > l_09_.rpf` |
| Original | `l_09__hd_0_3_-1.ydr.full` und `.sys`, jeweils 230944 Bytes, bytegleich |
| SHA-256 | `6249b0ebb3b83047ffae671759c264c075b5dd227c5be938ba5e98b56da5381d` |
| Bindung | JOAAT `0xa8150e5f`, `l_09__strm_0_ymap.xml`, Entity 80, HD |
| Originaltransform | Game `[-288,992,131.083]`, Quaternion `[0,0,0,1]`, Skalierung `[1,1,1]` |
| Runtime | `[-288,131.083,-992]`, positive Skalierung |
| Materialien | 8 vollständige Vier-Layer-Vorschaupläne, benötigte Originaltexturen vorhanden |
| GLB | 1365768 Bytes; SHA-256 `f541ef38a2f5695a319f5b3e082f341f71e0b0600f07eef93796eac848d21120` |
| Quellszene | **147 Platzierungen / 22 Terrain-Tiles**, weiterhin 103 Gebäude/Details und 22 Straßen |

Originale unverändert unter `D:/Projects/RDO-RPG/data/raw/openiv-batches/valentine-spatial/06-boundary-gaps/l_09_.rpf/models/l_09__hd_0_3_-1_ydr/`. Vorherige **146 Platzierungen und 142 unterschiedliche Assetdateien** sind unverändert. Original nach Konvertierung erneut gehasht. Keine Originalgeometrie verschoben oder durch Ersatzformen ergänzt.

## Frische örtliche Prüfung

- Quellanker `val_05_glue_02` / `anchor:valentine:fe71a5879b866eab` bei `[-259.2714,-969.0496]`: echter Bodentreffer auf **136.01905 m**. Das ist eine lokale Probe, keine gesamte Straßenfreigabe.
- Neuer kurzer Abschnitt auf dem Tile in beide Richtungen per Tastatur durchlaufen, aktive Kollision/Noclip aus. Teleport ausschließlich zur Initialisierung.
- Die früheren sieben nachgelieferten Tiles erneut bestanden: 17 Quellanker und sieben beidseitige lokale Abschnitte.
- **126 Grenzkanten beidseitig abgewiesen**, Inspector und Spiel identische 147 Platzierungen, keine geladenen Gebäude-Bounds außerhalb.
- Gleiches 10-m-Raster: **898 statt 856** von 1657 Punkten treffen Bodendreiecke; **759 statt 801** bleiben offen. 42 zusätzliche Treffer, keine daraus abgeleitete Flächenquote oder Vollroutenabnahme.
- Akquisitionsbounds: 64 schneidende HD-Kandidaten, **22 integriert / 42 fehlend**. Bounds sind keine Mesh-Abdeckung.
- Keine unerwarteten Browser-/HTTP-/Textur-/Konsolenfehler. Inspector-/Laufansichten geprüft; Nachbarlücken und vorhandene Materialgrenzen bleiben sichtbar. Die Vier-Layer-Vorschau ist keine vollständige native RDR2-Shaderabnahme.

Zwei parallel ausgeführte alte Kurzlaufproben verfehlten ihren engen Zielnähe-Samplingpunkt durch dokumentiertes Überschreiten des Ziels. Die Fehlberichte wurden erhalten. Beide Prüfungen anschließend seriell mit unveränderten Laufassertionen bestanden; keine Geometrie-/Eingabekorrektur und keine abgeschwächte Abnahme. Der alte Batch-06-Test akzeptiert lediglich zusätzliche unabhängig erworbene Tiles über seinem historischen Mindeststand.

## Vollständige Archivansichten und nächster kleiner Auftrag

Die Bilder zeigen 88 Drawables. Die **64 lesbaren HD-Terrainnamen** sind einzeln an die jeweiligen Screenshots gebunden und per JOAAT abgeglichen: 55 betreffen den registrierten Umfang, davon 33 noch ohne Ressource. Die neun fehlenden Kandidaten anderer Sektoren behalten unbekannte Originalnamen `[FLAG: Data Missing]`. Ein belegter Name beseitigt nicht die fehlende Geometrie.

Nächste drei Dateien: `l_09__hd_0_-4_-1.ydr`, `l_09__hd_0_-2_-4.ydr`, `l_09__hd_0_-1_-3.ydr`. Auswahl nach fehlenden 10-m-Proben innerhalb der jeweiligen Quell-Bounds und Nähe bis 20 m zu Originalstraßen. Keine geratenen Straßen oder neue Platzierungen. [Exakte Exportanleitung, angelegte Ziele und Erfolgskontrolle](Valentine-Benoetigte-Zuarbeit-2026-10-17.md).

## Reproduktion und Evidenz

Aktiver Restart: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`.

```powershell
& tools/rdo_pipeline/.venv/Scripts/python.exe data/runtime/valentine/boundary-gap-07/intake.py
# Konvertierung wie Batch 06 mit --only l_09__hd_0_3_-1, neue Ressource erhalten.
# assemble-source-scene: source-audit aus boundary-gap-07, übrige Previewpfade unverändert.
& tools/rdo_pipeline/.venv/Scripts/python.exe data/runtime/valentine/boundary-gap-07/prepare_receipt.py
node scripts/e2e-boundary-terrain-07.mjs http://127.0.0.1:4178
node scripts/e2e-boundary-terrain-06.mjs http://127.0.0.1:4178
node scripts/e2e-terrain-gaps.mjs http://127.0.0.1:4178
node scripts/e2e-valentine-boundary.mjs http://127.0.0.1:4178
```

Browserprüfungen seriell, keine Builds/TS-Edits währenddessen. 145 Pipeline-Tests und Pflicht-Build bestanden. Quellen-Audit: 157 Modellnamen, gleiche 209 XML-Eingänge. Beleg: [Batch07-JSON](Valentine-Terrain-Batch07-2026-10-17.json). Lokale ignorierte Original-/Material-/Katalog-/Priorisierungsbelege unter `data/runtime/valentine/boundary-gap-07/`, Rohberichte/Screenshots unter `test-artifacts/`. Referenzstrukturen unverändert gegenüber den bereits geprüften Pipelinefeldern (Archetype-Hash, HD-LOD, Position/Quaternion/Skalierung und Bounds); keine Parseränderung. Lokale Referenzstände: Sollumz `2cae10b4f14eb0ed2aea92bfd7d8a83fb4c8f769`, FiveM `c825d6d1cab8ce3330bbf2ee3e552a4516dc48d7`, CodeWalker `485d56bec00262ed7fa472261cce7bbc6202b96e`.

H4R-28 bleibt wegen fehlender Gesamtdeckung/Materialabnahme In Progress. Vollständige Route, alle Hauszugänge, Serverphysik und Multiplayer bleiben getrennte Gates. Keine Modelle/Texturpakete versioniert, kein Upload, Commit oder Push.
