# Valentine: drei weitere Terrain-Dateien übernommen

Stand 17.10.2026 · H4R-28 / H4R-27. **Alle drei angeforderten Exporte sind erledigt, integriert und lokal geprüft. Nicht erneut exportieren.** Die Dateien lagen im bisherigen `06-boundary-gaps`-Ordner; sie wurden dort erhalten und nicht dupliziert oder umbenannt.

## Übernommene Originale

| Originaldatei | Quell-Entity / Game-Position | Originalbytes je `.full`/`.sys` | Materialpläne |
| --- | --- | --- | --- |
| `l_09__hd_0_-4_-1.ydr` | `l_09__strm_0_ymap.xml`, Entity 48, `[-288.0, 544.0, 97.64792]` | 351504 | 7 vollständig |
| `l_09__hd_0_-2_-4.ydr` | `l_09__strm_0_ymap.xml`, Entity 35, `[-479.9954, 672.001, 106.4014]` | 161488 | 4 vollständig |
| `l_09__hd_0_-1_-3.ydr` | `l_09__strm_0_ymap.xml`, Entity 26, `[-416.0, 736.0037, 112.9207]` | 196608 | 9 vollständig |

Wörtliche Namen aus beiden vollständigen OpenIV-Screenshots, exakte JOAAT-Zuordnung und Original-Transforms sind belegt. Archiv: `RDR 2 > levels_5.rpf > levels > rdr3 > terrain > jklm_07_10 > l_09_.rpf`. Alle Quaternionen/Skalen unverändert, Three-Achsen `[gameX,elevation,-gameY]`. Originale vor und nach Konvertierung gehasht. SHA-256, tatsächliche absolute Rohpfade, GLBs und Provenienz im [Batch08-Beleg](Valentine-Terrain-Batch08-2026-10-17.json).

## Nachweis und Grenzen

- **150 Platzierungen / 25 Terrain-Tiles** in Spiel und Inspector; weiterhin 103 Gebäude/Details und 22 Straßen. Bisherige 147 Platzierungen und 143 unterschiedliche Assetdateien unverändert.
- Alle 20 Materialpläne dieser drei Tiles vollständig aufgelöst; drei zusätzlich benötigte Originaltexturen vorhanden. Der Assembler verweigerte zunächst korrekt die Promotion, weil der Export in einem falschen Vorschau-Unterordner stand. Nur GLB-deklarierte PNG-Abhängigkeiten wurden mit Byte-/Konfliktprüfung in `textures/terrain` bereitgestellt. Rohdaten unverändert, kein Parser-/Shadercode geändert.
- Auf jedem der drei Tiles einen freien Abschnitt aus geladenen Quell-Bounds gesucht, über echte Bodendreiecke geprüft und per Tastatur in beiden Richtungen durchlaufen. Kollision aktiv, Noclip aus; Teleport nur zur Initialisierung.
- 118 zuvor bodenlose Rasterproben unter den drei Quell-Bounds erneut gemessen: **111 treffen jetzt Mesh-Boden, sieben weiterhin nicht**. Keine Vollabdeckung aus Bounds behauptet.
- Identisches Gesamtraster mit 1657 Punkten: **1009 statt 898 Bodentreffer**, **648 statt 759 ohne Boden**. Keine Flächenquote oder durchgängige Routenfreigabe daraus ableiten.
- **126 Grenzkanten beidseitig gesperrt**, keine geladenen Gebäude-Bounds außerhalb, keine unerwarteten JS-/HTTP-/Textur-/Konsolenfehler. Alle sechs Inspector-/Laufansichten gesichtet: neue Quellmeshes sichtbar, Nachbarlücken und Materialnähte bleiben sichtbar; keine neue Transform-/Darstellungsblockade. Die vierlagige Materialvorschau ist weiterhin eine Annäherung, keine vollständige RDR2-PBR-Abnahme.
- Quellen-Audit: 160 Modellnamen, gleiche 209 XML-Eingänge. Runtime-Schema und Pflicht-Build bestanden. Bestehende Pipeline hat 145 grüne Tests; keine Parseränderung in diesem Schritt.

## Reproduktion

Im aktiven Restart:

```powershell
& tools/rdo_pipeline/.venv/Scripts/python.exe data/runtime/valentine/boundary-gap-08/prepare_receipt.py
node scripts/e2e-boundary-terrain-08.mjs http://127.0.0.1:4178
node scripts/e2e-valentine-boundary.mjs http://127.0.0.1:4178
```

Rohbelege und unveränderter Ausgangsstand unter `data/runtime/valentine/boundary-gap-08/`, Browserberichte/Screenshots unter `data/runtime/valentine/test-artifacts/boundary-gap-08/` sowie `boundary/`. Läufe seriell, keine Builds oder TS-Edits während einer Vite-Browserprobe.

39 schneidende HD-Bounds bleiben ohne integrierte Ressource: 30 Namen sind durch die vollständige `l_09`-Liste bekannt, neun Originalnamen anderer Sektoren bleiben `[FLAG: Data Missing]`. Das ist eine technische Restliste, kein Massenexportauftrag. Aktuell keine weitere Pflichtlieferung. H4R-28 bleibt bis zur vollständigen Terrain-/Materialabnahme In Progress; Route, Serverphysik, Hauszugänge und Multiplayer separat offen. Kein Upload, Commit oder Push.
