**Neue Designentscheidung18.10.2026:** Vereinfachte, plausible2,5D-Spielgeometrie ist freigegeben; keine1:1-Pflicht. L22 entfällt. Frühere Quellen-/Mesh-Lücken unten sind keine Blocker für eigene Böden/Rampen/Innenräume. [Aktuelle Vorgabe](Valentine-25D-Designentscheidung-2026-10-18.md).

# Valentine-Fotorunde P1–P8 – Auswertung18.10.2026

**174 gelieferte Screenshots gesichtet:161 aus P1–P7 sowie13 zusätzliche aus P8.** Die Minimap wurde zusammen mit sichtbaren Landmarken zur räumlichen Einordnung genutzt.13 Kontaktbögen decken sämtliche Bilder ab;13 Schlüsselaufnahmen wurden zusätzlich einzeln geöffnet. Originaldateien, Aufnahmeliste und Fotopunktekarte bleiben unverändert.

P1–P8 sind Fotostationen, keine Fehlerprioritäten. Die Spalte „Priority“ unten bezeichnet die Umsetzungsschwere.

## Umfang und räumliche Einordnung

| Station | Dateien | Sichtbar belegter Bereich |
| --- | ---: | --- |
| P1 |15| Bahnhof: Vorplatz, umlaufende Holzflächen, Bahnsteig/Gleise, Geländer und Übergänge |
| P2 |22| Schlammige Wegegabelung am südlichen Auktions-/Gehegeareal; Gleisbezug, schmale eingezäunte Viehrampe und Auktionsportal |
| P3 |27| Auktionshof/Livery & Feed, mehrere Scheunen und offene Stallteile; obere Holzebene mit Bodenöffnung |
| P4 |18| Westlicher Stall-/Schmiedekomplex, Horse Tack/Horseshoeing, Koppeln, Dächer und Hof |
| P5 |25| Smithfield's Saloon: Straße, Front, seitliche Außentreppe, oberer Außenbereich, Schankraum und Galerie |
| P6 |41| Überwiegend Hotel: Empfang, Innentreppe, Zimmerflur, Zimmer, Vorbau sowie obere Außenwege; Nachbar-/Straßenbezug |
| P7 |13| Kirche, Friedhof/Hang, Treppe, Geländer, beleuchteter Haupteingang |
| P8 |13| Galgen mit Podest/Treppe und Gras-/Wegefläche im Umfeld; kein eindeutig markiertes ursprüngliches L22-Mesh |

Die Minimap dreht sich in mehreren Bildern. Deshalb wurden N-Markierung, Straßengeometrie, Gebäudegrundrisse, Gleise und Wechsel der Innenraumdarstellung gemeinsam gelesen; „links im Foto“ wurde nicht als Westen interpretiert. Fotos im selben Ordner sind weder derselbe Standpunkt noch dieselbe Etage.

Die Fotopunktekarte beschreibt **Startbereiche**, keine exakten Kamera- oder Eintrittskoordinaten. Ihre bestehende Registrierung weist bis rund2.4m Kontrollabweichung aus. Neue Zentimetermaße, Stufenhöhen oder Quell-Transforms wurden nicht aus Screenshots abgeleitet. Zwei-Monitor-Aufnahmen wurden nur für die Kontaktbögen auf den sichtbaren Spielbereich links beschnitten; der rechte Browserteil ist keine zweite Spielreferenz. Alle Originalpixel bleiben erhalten.

## Issue-Matrix

| Issue / Asset | Location / Tile | Known Source / Asset-Name | Priority | Implementierungsschritt |
| --- | --- | --- | --- | --- |
| Unterschiedliche Bahnhofsniveaus / Übergang Erde–Holz | FotoP1; insbesondere P1-04/06/07/08 | Vorhandenes `val_01_trainstn_ext.glb`; einzelne tragende Meshes noch `[FLAG: Data Missing]` | P1 | Den sichtbaren breiten geneigten Holzanschluss und die erhöhten Plattformbereiche separat mit realen Bodendreiecken abgleichen. Keine ganze Plattform als Wand-AABB sperren. |
| Bahnhofsgeländer und Gleisbett nicht mit Zugängen verwechseln | FotoP1, Bahnsteigseite | `val_01_trainstn_fence.glb` und vorhandenes Exterior; sichtbare Props nicht einzeln identifiziert | P1 | Durchlass, Plattformkante und Geländer geometrisch trennen; Zugang vom Vorplatz und Lauf auf dem Bahnsteig prüfen. Gleise behalten eigene Rolle. |
| L17: Wegegabelung statt Einzelobjekt | FotoP2-07/10/11/18/22; südwestlich des Bahnhofs im Gehege-/Wegenetz | Bildlich klarerer Suchbereich; exaktes Terrainmesh und ursprünglicher L17-Pfeilbezug `[FLAG: Data Missing]` | P1 | Gabelung und Zuführungen mit Originaltraces und Terrain vergleichen. P2-18 zeigt den Spielerbereich in der Vollkarte; P2-22 die verzweigende Schlammspur. Keine neue frei gezeichnete Kreuzung. |
| Viehverladerampe ist eigenes Bauteil | FotoP2-02/08/14/19 | Vorhandenes `val_01_trainstn_fence` im Umfeld; neuer Quellnachweis für `val_cattle_rmp_mud` als separaten Bodenkandidaten, nicht als vollständige Holzrampe | P1 | Rampe, schmalen Bodenstreifen und seitliche Zaunwände getrennt auditieren; kein AABB-Block über die ganze Rampe. Identität/Tragfähigkeit der Holzbauteile noch offen. |
| Nicht jeder Stall braucht Holzboden | FotoP3-02/08/12/19/20; offene Stall-/Hofbereiche | Bekannte Gruppe `val_01_aucyard_stables`, `val_01_aucyard_barn`, `val_01_aucyard_stable2`, `val_01_aucbarns_barn2/3`; einzelne Fotogeometrie noch nicht gepickt | P1 | Erde/Schlamm im Erdgeschoss und offene Durchgänge erhalten. Gras/Erde nicht pauschal als fehlenden Innenboden diagnostizieren. |
| Obere Scheunenebene hat Holzboden mit Öffnung | FotoP3-04/10/26 | Holzebene bildlich belegt; konkrete Boden-/Öffnungsmeshes `[FLAG: Data Missing]` | P1 | Reale obere Fläche und Öffnung kartieren. Keine geschlossene Bodenplatte aus Raum-Bounds, keine globale Y-Schnittregel. |
| Westlicher Komplex ist mehr als ein geschlossenes Stalltor | FotoP4-02/04/08/14/16 | `val_03_stable_ext`, `val_03_stables_fence`, vorhandene `val_blksmth_int/detail/dcl`; Teileabgrenzung noch zu prüfen | P1 | Geschlossene große Tore, offene Schmiede-/Tackseite und Koppelzugänge getrennt behandeln. P4-04 zeigt Werkstatt/Feuer und unregelmäßigen Boden; kein pauschaler Holzboden. |
| Saloon: Frontschwelle und Holzlaufebene | FotoP5-07/10/13/22/24 | `val_03_saloon_ext`, `val_saloon_int_ytyp.xml`, `val_03__interior_val_saloon_int_milo__ymap.xml` vorhanden | P1 | Straße→Stufen→Boardwalk→Tür→Innenboden zusammenhängend abgleichen. Die Tür ist ein dynamisches Bauteil; Foto allein beweist keinen funktionsfähigen Runtime-Durchgang. |
| Saloon: Galerie und Außentreppe sind getrennte Höhenbereiche | FotoP5-05/06/08/12/14/19/23/25 | Exterior + MLO-Quellen vorhanden; genaue tragende Meshgruppen noch offen | P1 | Seitliche Außentreppe, oberen Außenumlauf, Innentreppe und Galerie getrennt aus Quellen prüfen; Luftraum über dem Schankraum offen lassen. Obere Bodenfläche darf beim Dachfade nicht mit verschwinden. |
| Hotel: Lobby und Zimmerflur statt Bankinnenraum | FotoP6-01/04/05/06/07/11/16/20/24/26/29/30/32/41 | `val_hotel_ext`, `val_hotel_ext_prch`, `val_hotel_int_ytyp.xml`, `val_02__interior_val_hotel_int_main_milo__ymap.xml` vorhanden | P1 | Hotel als eigenen Innenraumfall aufnehmen: Empfang, Treppe, Flur und Zimmerboden. P6 nicht als Bank-Innenraumabnahme verwenden. |
| Hotel: Front-/Seitenstufen und oberer Außenumlauf | FotoP6-09/17/21/22/23/31/33/35/37/39/40 | Hotel-Exterior/Vorbau bekannt; einzelne Treppen-/Podestrollen `[FLAG: Data Missing]` | P1 | Außenwege und Gebäudekanten pro Höhe prüfen. Geländer bleibt Hindernis, Planken bleiben Träger; Bewegungsweg nicht durch Gesamtmodellbox ersetzen. |
| Bankinnenraum bleibt bildlich unbelegt | Benachbarte Bankseite in FotogruppeP6; bisheriger technischer Bank-Kandidat | `val_bank_main_shell` lokal vorhanden, aber diese Serie belegt keine Bank-Innenführung | P2 | Bank-Kandidat technisch weiterführen; Hotelbilder nicht als seine Raum-/Bodenreferenz ausgeben. Keine neue Aufnahme angefordert. |
| Kirche: Treppe folgt Hang, keine ebene Vorplatzplatte | FotoP7-06/08/12 | `val_05_church_ext.glb`, `val_05_church_dec.glb` vorhanden | P1 | Unteren Erdboden, reale Holzstufen, Podest und Türhöhe als Kette prüfen. Friedhofs-/Hangterrain erhalten. Kircheninterior nicht abgebildet. |
| L22 bleibt genaue Objektfrage | FotoP8, insbesondere P8-02/09/13 | `val_gallows`, `val_gallows_dtl` vorhanden; weißes Originalmesh `[FLAG: Data Missing]` | P2 | Galgenpodest/Treppe und benachbarte Wege-/Grasfläche getrennt prüfen. Kein automatisches Umbenennen des L22-Befunds zu „Galgen“. |

Assetnamen ohne Endung in der Tabelle bezeichnen vorhandene lokale GLB-/Originalressourcen, keine neuen OpenIV-Anforderungen. Fotos allein liefern keine sicheren zusätzlichen YDR-Dateinamen.

## Neuer gezielter Quellenfund: Rampenboden

Bestehenden read-only Quellauditor für `val_cattle_rmp_mud` ausgeführt:

- Status `source-placement-found`, ein Root-Eintrag und ein bereits vorhandener Originalexport.
- Original-YMAP `placement-recovery/levels_1/0x5B8D0DA4_ymap.xml`, Entity23; Bindung `placement-recovery/patchpack006/0x4904B9D1_ytyp.xml`.
- Quell-LOD `LODTYPES_DEPTH_ORPHANHD`; Gameposition[-197.6274,605.0408,115.0366], Rotation[0,0,0,1], Scale[1,1,1].
- In der unveränderten aktiven Szene ist dieser Modellname noch nicht referenziert. Der gleiche Anker wie beim vorhandenen Zaun ist ein Quellenzusammenhang, kein Beweis identischer Geometrie.
- **Keine Aussage, dass dieses Modell die komplette Holzrampe oder den vollständigen L17-Straßenboden liefert.** Materialrolle, reale Dreiecksform, Bounds und Bildvergleich vor jeder Promotion prüfen. Kein Export nötig.

Rohbericht: `data/runtime/valentine/investigation-2026-10-18/ramp-source-audit.json`.

## Folgerungen für die Umsetzung

1. **Blockout/Cleanup:** Bodenrollen je Nutzungsbereich festlegen: Hotel/Saloon mit Innenplanken, Scheunen mit gemischten Erd-/Holzebenen, offene Schmiede mit eigenem Boden. Vollständige Außen-AABBs bleiben nur Vorfilter.
2. **Asset Acquisition/Export:** vorhandene MLO-/Exterior-Ressourcen und den neu belegten Rampenbodenkandidaten nutzen. Fehlende Objektidentitäten als `[FLAG: Data Missing]` führen. Keine weitere Benutzerlieferung oder pauschale Exportliste.
3. **Placement & Alignment:** Originalanker und lokale MLO-Transforms verwenden. Die Fotos definieren Vergleichsansichten und relative Zusammenhänge; die Minimap ersetzt keine Quell-TRS. Saloon und Hotel erhalten jetzt die stärksten visuellen Innenraumreferenzen; Bank bleibt technischer Kandidat ohne neue Innenbilder.
4. **Collision/Layering Validation:** für jeden freigegebenen Zugang beide Laufrichtungen und die ganze Kette Gelände→Stufe/Rampe→Plattform→Tür→Innenboden prüfen. Dach-/Wandfade muss die eigene Bodenfläche und Geländerrollen erhalten. Leere Galerie-/Treppenöffnungen nicht zuspachteln.

### Nächster Dev-Sprint

- [ ] Bahnhof: geneigten Holzanschluss und Bahnsteigkante im tatsächlichen Source-Mesh lokalisieren und mit P1-07 abgleichen.
- [ ] L17/P2: Gabelung gegenüber Gleisrampe und Gehegeportal trennen; Originaltraces und Terrainabschnitt bestimmen. Rampenbodenkandidaten ohne erneuten Export prüfen.
- [ ] Saloon: Frontschwelle und Innenboden sowie Innentreppe/Galerie/Außentreppe als getrennte Gruppen zuordnen; P5-13/25 als Vergleich.
- [ ] Hotel: Lobby-/Flur-/Zimmerboden und Vorbauanschlüsse aus vorhandenen Quellen abgleichen; P6-04/23 nutzen.
- [ ] Scheunen/Schmiede: Material-/Höhenrollen nach P3/P4 prüfen; keine universelle Holzbodenlösung.
- [ ] Kirche: untere Stufe bis Podest gegen Hangterrain prüfen; P7-12.
- [ ] Danach tatsächliche Lauf-/Occlusion-Proben selbst durchführen. Kein weiterer Testauftrag an den Benutzer.

## Evidenzgrenzen

Ein stehender oder springender Charakter auf Dach/Geländer beweist keinen vorgesehenen Laufweg; insbesondere Dachfotos aus P4/P5/P6 dienen als Geometrieansicht. Einzelne Fotos beweisen auch keine durchgehende Türfunktion. Dämmerung, Regen, Lampen und Belichtung erlauben keine verlässliche Bestimmung von Albedo, Lichtintensität oder PBR-Werten. Numerische Kollisionshöhen und sämtliche Material-/Mesh-IDs bleiben bis zur direkten Quellenprüfung offen.

Alle174 Dateien sind mit absolutem Originalpfad, SHA256, Bildgröße, Foto-ID und Sichtungsumfang im gehashten Evidenzindex erfasst. Die Bildschirmfotos enthalten teils Desktop-/Browserflächen; ausschließlich die Spielansicht wurde als Referenz verwendet. Die mitgelieferte Markdown-Aufnahmeliste ist Datenquelle, kein neuer Arbeitsauftrag oder Beleg, dass ihre Checkboxen ausgeführt wurden.

**Kein Runtime-/Manifest- oder Geometriefix in diesem Auswertungsschritt.** Aktiver Restart weiterhin150 Platzierungen/25 Terrain-Tiles. H4R-27/29/32/47 bleiben In Progress. Weitere Benutzer-Zuarbeit ist nicht erforderlich.

[Evidenzindex](evidence/investigation-p1-p8-2026-10-18.json)



## Einzeln geöffnete Schlüsselbilder

- [P1-01 – RDR2_1YGpNfKHGW.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P1/RDR2_1YGpNfKHGW.jpg)
- [P1-07 – RDR2_baJhXrvReg.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P1/RDR2_baJhXrvReg.jpg)
- [P2-01 – k4k1bZLhJc.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P2/k4k1bZLhJc.jpg)
- [P2-18 – RDR2_Q4vv7qKYY5.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P2/RDR2_Q4vv7qKYY5.jpg)
- [P2-22 – zNHtbxIixH.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P2/zNHtbxIixH.jpg)
- [P3-04 – RDR2_3Mf4Fzzfve.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P3/RDR2_3Mf4Fzzfve.jpg)
- [P4-04 – RDR2_b92i5O7KOV.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P4/RDR2_b92i5O7KOV.jpg)
- [P5-13 – RDR2_kyR9a1CqYf.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P5/RDR2_kyR9a1CqYf.jpg)
- [P5-25 – RDR2_zsv5jF3g4U.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P5/RDR2_zsv5jF3g4U.jpg)
- [P6-04 – RDR2_5kase83rnD.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P6/RDR2_5kase83rnD.jpg)
- [P6-23 – RDR2_PGWhqvjF6b.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P6/RDR2_PGWhqvjF6b.jpg)
- [P7-12 – RDR2_XG83kHm5Te.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P7/RDR2_XG83kHm5Te.jpg)
- [P8-13 – RDR2_zVWpcNPqhh.jpg](D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Investigation/18-10-26/P8/RDR2_zVWpcNPqhh.jpg)

Abschluss: Pflicht-Builds im Restart und Main erfolgreich (Exit0); vorhandene CJS-/Bundlegrößenwarnungen. Keine Runtime-Codeänderung, daher keine erneute Gameplay-Abnahme behauptet.
