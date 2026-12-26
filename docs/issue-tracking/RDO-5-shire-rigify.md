# RDO-5 · Shire Rigify in Valentine

## Entscheidung

Das Rigify-Modell ist als `horse-04` im normalen Solo- und Mehrspielerfluss freigegeben. Die vorhandene Modellauswahl lädt weiterhin `data/runtime/player-models/horses/horse-04/model.glb`. Das Bestandsrig liegt mit seiner Provenienz unter `D:\Projects\RDO-RPG-Archive\rdo-5-shire-rigify-01a2594a\legacy-horse-04`. Der SHA-256 des Ersatzmodells steht in seiner [Provenienz](../../data/runtime/player-models/horses/horse-04/provenance.json).

| Kontakt | Rigify-Knoten | Verwendung |
| --- | --- | --- |
| Sattel | `mount_seat` unter `DEF-spine.004` | Weltposition für Becken, Steigbügel und Sitzübergang |
| Linkes und rechtes Gebiss | `rein_left`, `rein_right` unter `DEF-jaw` | Ansatzpunkte der Zügel zu den Händen des lokalen Reiters |
| Hufe | Vier Rigify-IK-Ketten | Gebackene Zyklen für Schritt, Trab, Canter und Galopp |

`MountPilot` setzt die zurückgelegte Strecke über die Schrittlänge der aktiven Gangart in Animationsphase um. Der Wechsel der Gangart wählt jeweils den gebackenen Zyklus mit seiner eigenen Stützphase. Die Reiterneigung bleibt geschwindigkeitsabhängig. `Mount` und `Dismount` folgen der Sitzüberblendung lokal und am zweiten Client. `Idle`, `Paw`, `Tail` und `Waste` werden über die bestehenden Ruheaktionen abgespielt. Die vorhandenen Standplatz-, Gelände-, Kollisions- und Grenzprüfungen bleiben für `horse-04` aktiv.

## Lokale Abnahme am 9. Dezember 2026

| Prüfung | Kommando | Ergebnis |
| --- | --- | --- |
| Build | `npx pnpm -r build` | Alle fünf buildfähigen Pakete, auch mit den Dateien aus dem Git-Index |
| Client | `npx pnpm --filter @rdo-rpg/client test` | 1.078 Tests im lokalen Arbeitsbaum und 1.045 im Stand aus dem Git-Index bestanden |
| Server | `RDO_REALTIME_RECONNECT=1` gesetzt, `npx pnpm --filter @rdo-rpg/server test` | 87 Tests bestanden, einschließlich der Echtzeit-Reconnect-Grenzen |
| Landschaft | `node --test scripts/authored-landscape.test.mjs` | 10 Tests bestanden |
| Governance | `node scripts/asset-catalog-audit.mjs --update --report` und `node scripts/verify-governance-handoff.mjs` | 12/12, 1.839 katalogisierte GLBs, 0 Duplikatgruppen, 0 unreferenzierte Runtime-GLBs |
| GLB | `npx pnpm exec gltf-transform validate data/runtime/player-models/horses/horse-04/model.glb` und `node scripts/rigging/validate-shire-asset.mjs` | 0 glTF-Fehler, eine Warnung zum Skinned-Mesh-Elternknoten. In Three.js lag die niedrigste Stelle in 97 Stichproben pro Gangzyklus maximal 1,1 cm unter der Standebene. |
| Bahnhof und Hauptstraße | `node scripts/e2e-valentine-session-join.mjs http://127.0.0.1:4268 solo-smoke` | Bahnhofsspawn mit WASD und erster F-Aufstieg mit Ritt und Abstieg auf der Hauptstraße bestanden |
| Shire-Solo | `node scripts/rigging/check-shire-valentine.mjs http://127.0.0.1:4268 <Nachweisordner>` | Tatsächlich geladenes GLB per Hash bestätigt. SHA-256 von `horse-04/model.glb`: `56394fb1a53e49faf70b1207f5acda80cbd807b7e4e7f66c55ba3d12a216f632`. Vier Gangarten, Galopp bei 8,6 m/s, Ausdauerverbrauch, Auf- und Abstieg, Geländehöhe, Grenzprüfung und Treffer an geladener Hofkollision bestanden. |
| Privater Raum | `RDO_SHIRE_REMOTE_SMOKE=1` gesetzt, `node scripts/e2e-valentine-session-join.mjs http://127.0.0.1:4268 private` | Gegenclient sah Shire, Sattel und beide Sitzübergänge. Wiederbeitritt und Freigabe bestanden. |

Die Vite-Läufe verwendeten lokale Laufzeitdaten und einen lokalen Server mit PGlite im Speicher. Der Hufvergleich zeigt eine Reduktion des Rutschens von `159,9 cm` auf `1,8 cm`. Screenshots, Messwerte und Logs liegen unter `C:\Users\h4rea\.codex\visualizations\2026\12\09\01a2594a-356a-7d40-ace7-c03350fb9409`. Der historische Hufvergleich vom 27. November und die Runtime-Nachweise sind in [RDO-5](https://linear.app/h4real82/issue/RDO-5/shire-rigify-integration-spike-mount-seat-zugel-and-ubergange) hinterlegt.

## Erneuter Export

Die Framebereiche stammen aus dem lokalen `Shire-Rigify.blend`-Pilot. Der PowerShell-7-Wrapper nutzte die installierte Blender-Version 5.3.0. Der Export ergänzt die Kontaktsockets und benennt die gebackenen Bereiche als eigenständige Clips.

```powershell
& 'D:\Projects\Default Temp Workdir\scripts\Invoke-AssetTool.ps1' Blender --background --python scripts/rigging/bake-shire-gaits.py '--' $shireBlend $shireCandidate
if ($LASTEXITCODE) { exit $LASTEXITCODE }
npx pnpm exec gltf-transform prune $shireCandidate $shirePruned --keep-leaves true
if ($LASTEXITCODE) { exit $LASTEXITCODE }
npx pnpm exec gltf-transform dedup $shirePruned $shireDedup
if ($LASTEXITCODE) { exit $LASTEXITCODE }
npx pnpm exec gltf-transform resample $shireDedup $shireRuntime
if ($LASTEXITCODE) { exit $LASTEXITCODE }
node scripts/rigging/validate-shire-asset.mjs $shireRuntime
```
