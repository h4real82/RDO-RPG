**Neue Designentscheidung18.10.2026:** Vereinfachte, plausible2,5D-Spielgeometrie ist freigegeben; keine1:1-Pflicht. L22 entfällt. Frühere Quellen-/Mesh-Lücken unten sind keine Blocker für eigene Böden/Rampen/Innenräume. [Aktuelle Vorgabe](Valentine-25D-Designentscheidung-2026-10-18.md).

# Innenböden und lesbare Durchgänge – Quellenstand18.10.2026

**H4R-47/29/32: Quellenarbeit begonnen; noch kein Innenraum-Fix in der Spielvorschau.** Der Benutzer beendet die Testzuarbeit. Gras statt erkennbarer Innenböden und schwer lesbare Durchgänge werden als zusammenhängendes Orientierungs- und Zugangsproblem behandelt. Möblierung bleibt nachrangig.

## Befund

Der aktive Aufbau `assemble_source_scene` ist ausdrücklich eine Exterior-Assembly: HD-Weltwurzeln werden berücksichtigt; lokale MLO-Kinder und optionale Entity-Sets werden nicht ungeprüft aktiviert. Die Bank-Innenhülle `val_bank_main_shell` und die Laden-Innenhülle `val_genstore_int_shell` fehlen im aktiven Manifest. Beide liegen bereits als Originalexport und konvertiertes Material-GLB lokal vor.

Das belegt eine Lücke zwischen Außenhülle und bereitgestellten Innenraumkomponenten. Die konkrete Ursache jeder sichtbaren Grasfläche sowie der live blockierten Tür ist noch nicht einzeln geometrisch bestimmt. Eine vorhandene Textur oder ein Portal allein beweist keinen nutzbaren Fußboden oder Zugang.

Neues wiederholbares Prüfwerkzeug: `tools/audit_valentine_interiors.py` und `rdo_pipeline.interior_sources`. Es liest die lokalen val-YTYPs, verknüpft CMloInstanceDef-Anker und tatsächlich bekannte Originaldateinamen und hält Raumgrenzen/Portale/optionale Sets getrennt. Rohdaten werden nicht verändert, vorhandene Berichte nicht überschrieben, Runtime-Manifeste nicht erweitert.

**Ergebnis:14 Innenraumdefinitionen,14 Anker,45 Räume,181 Portale.** Von1008 unterschiedlichen Objektverweisen lassen sich219 mit lokalen Originalexporten verbinden. Die übrigen789 sind fehlende/uneindeutige Ressourcenbelege, **keine Exportauftragsliste**. Hashes bleiben Lookup-Werte und werden nicht als Originaldateinamen ausgegeben.

## Vorhandene Quellen / Priorität

| Issue / Asset | Location / Tile | Known Source / Asset-Name | Priority | Implementierungsschritt |
| --- | --- | --- | --- | --- |
| Bank-Innenboden/-hülle | Bank-MLO;5 Räume/18 Portale | `ymap/val_bank_int_ytyp.xml`, `val_02__interior_val_bank_int_main_milo__ymap.xml`; Original `models/val_bank_main_shell_ydr/val_bank_main_shell.ydr.full` vorhanden | P1 | Quellen-TRS für Basismitglied ermittelt; vorhandenes19-Mesh-Material-GLB als erster isolierter Kandidat vorbereiten. Boden-/Schwellenprüfung vor Promotion. |
| Laden-Innenboden/-hülle | General Store;4 Räume/9 Portale | `val_genstore_int_ytyp.xml`, `val_03__interior_val_genstore_milo__ymap.xml`; `val_genstore_int_shell.ydr.full` vorhanden | P1 | Zweiter Kandidat mit13-Mesh-Material-GLB und Originalanker; gleiche Abnahmekriterien. |
| Saloon-Innenraum |4 Räume/26 Portale | `val_saloon_int_ytyp.xml`, zugehöriger MLO-Anker vorhanden | P1 | Basismitglieder einzeln nach tatsächlicher Geometrie prüfen; keine komplette Entity-Set-Aktivierung. |
| Übrige Innenräume | Gunsmith, Hotel, Bahnhof, Jail, Arzt, Stall, Carriagehouse, Kino,2 Wohnhausgruppen, zweiter Saloon | Lokale YTYPs und passende Anker vorhanden | P2 | Quellen-/Komponentenbestand nach Pilot abarbeiten; unbekannte Modellnamen bleiben `[FLAG: Data Missing]`. |
| Durchgangsorientierung | Sichtbarer Türrahmen / Portalbereiche | Portal-Ecken und Raumverbindungen vorhanden; Passierbarkeit unbewiesen | P1 | Sichtbare Öffnung, realer Boden und bidirektionale Körperfreiheit müssen gemeinsam stimmen. Erst danach einen Zugang im Spiel als benutzbar hervorheben. |
| Innenfläche / Geschosssicht | Je Gebäude | Räume haben Bounds, jedoch keinen dadurch bewiesenen Boden-Footprint | P1 | Tatsächliche tragende Dreiecke/Öffnungen prüfen. Keine pauschale Bodenplatte aus Außen- oder Raum-AABB. |

## Konkrete Vorbereitung

Unter `data/runtime/valentine/interior-audit/2026-10-18-shell-preparation.json` sind Bank und Laden als **nicht promovierte Kandidaten** mit Rohdatenhash, Anker, lokalem Kind-TRS, zusammengesetztem Welt-TRS und vorhandenem GLB-Hash dokumentiert.

Bank-Kandidatenursprung in Three: X−306.42632559,Y119.451919,Z−771.189722. Laden: X−323.53531797,Y118.270546,Z−800.255564. **Dies sind Modellursprünge, keine behaupteten begehbaren Bodenhöhen.** Kein Recenter, keine Negativskalierung, kein Platzieren nach Augenmaß.

Lokale GLBs: `data/runtime/valentine/material-preview/val_bank_main_shell.glb` (21,636,384Bytes) und `val_genstore_int_shell.glb` (12,239,156Bytes). Bank enthält unter anderem die Bildreferenz `val_fl_banktile01_ab`. Vor Runtime-Freigabe bleiben Herkunft/Kalibrierung, Dreiecksabdeckung, Materialtreue und Laufprüfung zu bestätigen. Keine Binärdatei wird Git hinzugefügt.

## Nächster Dev-Sprint

1. **Blockout/Cleanup:** Bank als kleinen Pilot festlegen, tatsächlichen Boden und Tür-/Treppendreiecke aus der vorhandenen Hülle auditieren. Außenkarte unverändert lassen.
2. **Asset Acquisition/Export:** vorhandene Originale und GLBs weiterverwenden; Ursprung/Materialquelle nachweisen. Aktuell kein zusätzlicher OpenIV-Auftrag. Unbekannte Originalnamen zuerst intern identifizieren.
3. **Placement & Alignment:** Bank-Basismitglied anhand Anker×lokalem TRS in isolierter Szene prüfen; Türschwelle mit Außen-Boardwalk abgleichen. Anschließend Laden mit demselben Verfahren.
4. **Collision/Layering Validation:** tatsächlicher Lauf hinein und wieder hinaus, Boden bleibt sichtbar/tragend, nur störende Wände/Dächer verblassen, kein Gras durch fehlende/zu tiefe Bodenfläche. Keine pauschale Abschaltung von Wänden.
5. Erst nach bestandener Pilotabnahme selektiv ins autoritative Manifest übernehmen. Weitere Häuser danach; Einrichtung und dekorative Hinweise später.

## Validierung und Primärabgleich

150/150 Pipeline-Tests bestanden; neue5 Tests zuerst mit fehlendem Auditor rot, danach grün. Geprüft werden Quellanker, tatsächliche Dateizuordnung, unveränderte Eingaben, getrennte optionale Sets, unbekannte Hashnamen und ungültige Portalindizes/-Ecken.18 gezielte MLO-/Placementtests ebenfalls bestanden. Frischer unabhängiger Review der drei neuen Dateien: keine P1/P2-Blocker;5 Tests und Pflicht-Build im Restart unabhängig bestanden. Keine Browserabnahme für Innenräume behauptet, da die Laufzeitszene unverändert ist.

RDR2-XML-Felder wurden mit den vorhandenen konkreten Exporten verglichen; folgende Primärimplementierungen dienen als Strukturvergleich, **nicht als vollständige RDR2-Kompatibilitätszusage**:

- [Sollumz Import](https://github.com/Sollumz/Sollumz/blob/e59621849a4a62489b45a7f4914309e00da313f2/ytyp/ytypimport.py): Entities, Räume, Portal-Ecken/Room-Links und getrennte Entity-Sets; Revision `e59621849a4a62489b45a7f4914309e00da313f2`.
- [CitizenFX InteriorExtraNatives](https://github.com/citizenfx/fivem/blob/50b3f9b335573cb792fb78d991ea21d66c98520b/code/components/extra-natives-five/src/InteriorExtraNatives.cpp): Portal-/Raumfelder; Revision `50b3f9b335573cb792fb78d991ea21d66c98520b`.
- [CodeWalker MetaTypes](https://github.com/dexyfex/CodeWalker/blob/485d56bec00262ed7fa472261cce7bbc6202b96e/CodeWalker.Core/GameFiles/MetaTypes/MetaTypes.cs): CMloPortalDef/Room-Feldstruktur; Revision `485d56bec00262ed7fa472261cce7bbc6202b96e`.

Unbekannte RDR2-Felder werden nicht als Türlogik interpretiert. Ein Sichtportal kann auch ein Fenster sein. Raum-Bounds sind keine Böden. Optionale Sets werden erfasst, nicht aktiviert.

Rohbericht `data/runtime/valentine/interior-audit/2026-10-18-source-report.json`; kompakter gehashter Index unter `docs/planning/evidence/interior-sources-2026-10-18.json`. Aktives Manifest weiterhin150 Platzierungen/25 Terrain-Tiles; ursprüngliches App-Feedback unverändert. Keine Commits, Uploads oder Live-Schemaänderungen. H4R-47/29/32 bleiben In Progress.

**Keine weitere Benutzer-Zuarbeit nötig.** Die früheren optionalen Sicht-/Festhäng-/L22-Proben entfallen.


Abschluss: Pflicht-Builds in Restart und Main erfolgreich (Exit0); bekannte CJS-/Bundlegrößenwarnungen. CLI-Schutz gegen Ausgabe im Rohdatenbaum und gegen Überschreiben zusätzlich praktisch geprüft.


## Neue Bildbelege P1–P8

174 Aufnahmen ausgewertet. Saloon und Hotel haben nun direkte Innenraum-/Treppen-/Bodenreferenzen. Die Bank bleibt technischer Pilotkandidat; P6 ist keine Bank-Innenraumserie. Scheunen haben gemischte Erd-/Holzebenen, die offene Schmiede einen eigenen Boden. Keine universelle Holzbodenplatte. [Bildmatrix und Sprint](Investigation-P1-P8-2026-10-18.md).
