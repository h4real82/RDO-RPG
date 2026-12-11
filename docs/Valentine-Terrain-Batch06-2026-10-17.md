# Valentine: zusätzlicher Terrainexport übernommen

Stand: 17.10.2026, nach der Lieferung um 20:40 Uhr. [H4R-28](https://linear.app/h4real82/issue/H4R-28), Quellszene unter H4R-27. **`l_09__hd_0_2_0.ydr` ist vollständig übernommen und lokal integriert. Aktuell ist kein weiterer Pflichtexport von dir erforderlich.**

## Quelle und Platzierung

| Merkmal | Geprüfter Wert |
| --- | --- |
| Originaldatei | `l_09__hd_0_2_0.ydr` |
| Archivbeleg | Benutzer-OpenIV-Bild: `levels_5.rpf > levels > rdr3 > terrain > jklm_07_10 > l_09_.rpf` |
| Gelieferte Dateien | `.ydr.full` und `.ydr.sys`, jeweils 427632 Bytes; beide enthalten denselben Exportinhalt |
| Original-SHA-256 | `354a4224389b4de48fd9acad0a03caa976892cf08df1beea50590b6f70dd6e24` |
| Identität | JOAAT `0x75dc7464`, `l_09__strm_0_ymap.xml`, Entity 76, HD |
| Game-Position | `[-224, 927.9968, 133.935]` |
| Runtime-Position | `[-224, 133.935, -927.9968]`, unveränderte Einheitsrotation und Skalierung |
| Materialzuordnung | 11 vollständige Terrain-Lookup-/Vier-Layer-Pläne; alle benötigten Originaltexturen vorhanden |
| Laufzeitszene | 146 Platzierungen: 103 Gebäude/Details, 22 Straßen, **21 Terrain-Tiles** |

Originaldateien liegen unverändert unter:

```text
D:\Projects\RDO-RPG\data\raw\openiv-batches\valentine-spatial\06-boundary-gaps\l_09_.rpf\models\l_09__hd_0_2_0_ydr\
```

Das neue Vorschau-GLB hat 3008396 Bytes. Originalressource, GLB-Hash, Materialzuordnung und Quell-Transform sind im [Übernahmebeleg](Valentine-Terrain-Batch06-2026-10-17.json) dokumentiert. Keine neue Texturlieferung erforderlich. Die Darstellung verwendet die bestehende Vier-Layer-Vorschau; vollständige native RDR2-Materialtreue ist keine Abnahme dieses Schritts.

## Tatsächlich geprüft

- Sämtliche bisherigen **145 Platzierungen und 141 unterschiedlichen Assetdateien** sind unverändert; keine Geometrie wurde verschoben oder skaliert. Originalexport nach Konvertierung erneut gehasht.
- Beide bislang vom neuen Tile abhängigen Straßenanker treffen echte Bodendreiecke: `val_03_road_d_16` bei `[-220.5554,-897.4819]` mit Höhe **129.08145 m**, `val_03_road_d_17` bei `[-230.5529,-956.8841]` mit **137.06762 m**. Das sind lokale Höhenproben, kein Beleg einer vollständigen Straße.
- Freien kurzen Abschnitt auf dem neuen Tile in beide Richtungen per Tastatur durchlaufen; aktive Kollision, Noclip aus. Teleport ausschließlich zur Initialisierung des Testfalls.
- Auch die früheren sechs Terrain-Tiles, deren 15 Quellanker und sechs beidseitige Laufabschnitte erneut bestanden.
- Gesamte Ortsgrenze: alle **126 Kanten in beiden Richtungen** mit Grund `boundary` abgewiesen; keine geladenen Gebäude-Bounds außerhalb. Inspector und Spiel verwenden dieselben 146 Platzierungen.
- Identische 10-m-Stichprobe: **856 statt 820** von 1657 Punkten treffen Boden; **801 statt 837** bleiben ohne Boden. 36 zusätzliche Bodentreffer, keine daraus abgeleitete Flächenquote oder durchgängige Routenfreigabe.
- Bounds-Akquisition: unverändert 64 schneidende HD-Kandidaten, nun **21 integriert und 43 fehlend** statt 20/44. Boundsabdeckung bleibt von tatsächlicher Mesh-/Routenprüfung getrennt.
- Alle drei Browserprüfungen ohne unerwartete HTTP-, Textur- oder Konsolenfehler. Inspector- und Laufansicht visuell geprüft; Nachbarlücken und vorhandene Materialgrenzen bleiben sichtbar.

## Reproduktion und Evidenz

Aktiver Worktree: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`. Erweiterter Audit: `data/runtime/valentine/boundary-gap-06/source-audit/landmark-source-recovery.json`, 156 Modellnamen mit den bisherigen 209 XML-Eingängen. Die Assemblierung verwendet diesen Audit statt des früheren 155er-Audits; sonst dieselben Basis-/Material-/Terrain-Vorschaupfade des Issue-Runbooks.

```powershell
node scripts/e2e-boundary-terrain-06.mjs http://127.0.0.1:4178
node scripts/e2e-terrain-gaps.mjs http://127.0.0.1:4178
node scripts/e2e-valentine-boundary.mjs http://127.0.0.1:4178
```

Alle drei: Exit 0. Pipeline: **145 Tests bestanden**. Runtime-Schema-Validierung: Exit 0. Pflicht-Build `npx pnpm -r build`: Exit 0. Build und Browserprüfungen laufen nacheinander, um HMR-Unterbrechungen zu vermeiden.

Rohberichte lokal unter `data/runtime/valentine/test-artifacts/boundary-gap-06/report.json`, `terrain-gaps-2026-10-17/report.json` und `boundary/browser-report.json`. Herkunft/Hashes und erhaltene Ausgangsszene liegen unter `data/runtime/valentine/boundary-gap-06/`. Originaldaten bleiben lokal; keine Modelle oder Texturpakete versioniert, kein Upload, Commit oder Push.

## Weiter offen

H4R-28 bleibt wegen fehlender Gesamtdeckung und Material-/Höhenabnahme **In Progress**. Gesamtroute, Serverkollision, alle Hauszugänge und Online-Parität bleiben eigene Gates. `0xa8150e5f` und andere noch unbekannte Originalnamen bleiben **[FLAG: Data Missing]**. Eine aktuelle Suche über sämtliche lokalen Original-YDR-Dateinamen findet dafür keinen Treffer. Kein geratener nächster Exportname und keine erneute Anforderung deiner bereits ausgewerteten Ansicht.
