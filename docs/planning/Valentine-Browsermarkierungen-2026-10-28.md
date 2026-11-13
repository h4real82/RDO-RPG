# Minigame-Gelaendefehler: Abschluss28.10.2026

H4R-106: Gemeinsame Terrain-Ergaenzung aus dem parallelen Minigame-Chat uebernommen und unabhaengig geprueft. Zusatzfehler beim Export behoben: terrain-support.json erhaelt die bestaetigte mapBoundary aus courses.json, damit Patch-Clipping keinen undefined-Fehler wirft.16gezielte Terrain-/Kurstests und npx pnpm -r build bestanden. Kart1/2 starten im Browser; kompletter5Strecken-/19Loch-Test auf erneuten Wunsch komm zum ende gestoppt. Keine vollstaendige Minigame- oder Map-Abnahme. Neuer lokaler Snapshot r2 und Start-Valentine-Karte.cmd aktualisiert. Automation bleibt pausiert.

---

# Abschluss auf Benutzerwunsch28.10.2026

Benutzer: „komm zum ende“. Weitere Erweiterungen und lange Testläufe beendet; Fortsetzungsautomation PAUSED. Lokaler Prüfbau r2 wird abschließend bereitgestellt. **Keine vollständige Gesamt-Map-Abnahme:** Der abschließende durchgehende Stadtrundgang und erneute komplette37erEingangslauf wurden auf Wunsch gestoppt; Teilstände sind als `user-stop-partial.json` gesichert. Frisch bestanden:406Clienttests,20Generatorprüfungen,408Tür-/Treppenanschlussproben, unabhängiger Sheriff-/Kino-Straßen-Eintritt/Innenweg/Austritt und korrigierte Kinokasse. Sechs aktuelle Außenansichten ohne Seiten-/Shaderfehler visuell geprüft. Konkrete Vereinfachungen und Grenzen stehen unten.

Aktueller Bestand:854Zaunpanels,111Fässer,35Tränken,58Grabmarker an Quellpositionen, weitere Ladung/Heu/Kleinteile;4Zelte und3Wagen an Quellankern im richtigen Lagerfeld. Eigene Körper/Maße/UVs/Kollision bleiben authored-gameplay. Farben, Kleidungsmaterialien, natürliche Holzkisten, Kinowinkel und sichtbare Zugänge korrigiert. Der alte Prüfbau bleibt als Rückfall erhalten; neuer eigener Ordner `D:/Projects/RDO-RPG/data/runtime/valentine/map-preview-2026-10-28-r2`.

---

# Valentine: Korrektur der neun Browsermarkierungen28.10.2026

Status: In Arbeit, keine visuelle Gesamtabnahme. Benutzer ist mehrere Stunden außer Haus und hat selbstständige Fortsetzung, danach passende Linear-Issues, beauftragt. Aktiver Restart-Worktree; Main bleibt separat.

## Ausgangspunkt und geänderte Prüfmethode

Die Benutzerbilder widerlegen die frühere pauschale Map-Abnahme. Die alten37Eingangstests starteten neben den eigenen registrierten Rampen und belegten nicht, dass diese zum sichtbaren Originaleingang passen. Neue Versuche beginnen an unabhängig bestimmten Straßenpunkten und zielen auf sichtbare Fassaden-/Zeltöffnungen. Diagnoseartefakte: `data/runtime/valentine/feedback-2026-10-28/`.

## Erweiterter Quellabgleich und zweiter Batch

Die erste Grabmarker-Gruppe wurde durch58eigene Körper an echten CMapData-Positionen ersetzt. Die Blender-Prüfung der Dateien `val_05_grvestne_01/02/03_glue` ergab ausschließlich Schmutz-/Moosauflagen (Renderbucket2), **keine originalen Grabsteinkörper**. Diese Modelle wurden deshalb nicht als Grabsteine geladen. Die frühe Vermutung in der Arbeitsmeldung wurde damit korrigiert.

Ein zusätzlicher Modellnamen-Lookup gegen die primäre Discovery-Liste [femga/rdr3_discoveries](https://github.com/femga/rdr3_discoveries/blob/f729ba03f75a591ce5c841642dc873345242f612/objects/object_list.lua) löst607zuvor unzugeordnete Archetypnamen auf. Die JOAAT-Werte werden selbst berechnet und mit den Quellwerten verglichen.2.443eindeutige Platzierungskandidaten liegen innerhalb der aktiven Grenze;1.304davon werden als relevante Typen zentral in `data/reference/valentine/source-prop-adaptations.json` geführt. Jede Platzierung behält Modellnamen, Quellhash, Originalposition/-skala, Quelldatei, Entity-Index und SHA256. Quaternion/Basis folgen dem lokal geprüften Sollumz-/CodeWalker-Vertrag. **Das liefert weder Originalkörper noch vollständige OpenIV-Archivpfade oder vollständige Weltzustandsabnahme.**

Eigene Zaunlängen werden aus wiederkehrenden Abständen passender Quellplatzierungen abgeleitet und als Näherungen ausgewiesen. Generische frühere Hofraster wurden entfernt. Kleine Quellen-Dekoration kollidiert nicht; Zaun-/Grabkörper und Gebäude behalten gezielte Kollision. Tore stehen offen. Indoor-Objekte und Zugangskonflikte werden ausgewiesen statt Türen zuzustellen. Nach dem ersten Test wurden sechs Kollisionen an Station/Auktionshaus beseitigt: kleine Dekoration ohne Sperrkörper, Abstand zu sämtlichen tatsächlichen Verandatreppen. Danach408/408frische Anschlussprüfungen bestanden.

Aktueller generierter Bestand (zusätzlich zu den erhaltenen Original-Importen): `{"feedbags": 22, "woodpile": 5, "fence-panel": 840, "lantern": 19, "campfire": 2, "hay": 72, "trough": 35, "barrel": 111, "cargo": 114, "hitch": 22, "chair": 21, "bucket": 20, "source-fence-post": 75, "bench": 9, "milk-can": 3, "stump": 5, "planter": 6, "gravestone": 58, "table": 4, "grave-mound": 2, "source-open-gate": 28, "vegetable": 159}`. Vegetation: `{"tree": 530, "shrub": 145, "grass-tuft": 806, "barrel": 10, "streetlamp": 15, "telegraph-pole": 14}`. Diese Zahlen sind die real generierten Stückzahlen, keine Behauptung, jedes originale Detail der gesamten RDR2-Welt zu besitzen. Der Auslassungsbericht enthält288Einträge (darunter Indoor-/Zugangskonflikte und einzelne Zaunabschnitte); Modellnamenliste und unbekannte Originalmodelle bleiben getrennt.

Das Lager nutzt nun4Zelt- und3Wagenanker samt Orientierung aus `val_07__long_0_ymap.xml`. Kochtopf-/Tischanker stammen ebenfalls aus den Weltdateien. Eigene Geometrie/Abmessungen, Schattenbaum und vereinfachte Kollision bleiben authored-gameplay.

Zwei begrenzte Terrainfilter behandeln nördliche Quell-/Interpolationsnähte. Die Zahl benachbarter1m-Rasterzellen mit Steigung>0,7m/m sinkt im aktiven Gesamtraster von2.839auf2.497. Das ist **keine Freigabe der übrigen Steilstellen**. Gebäudebereiche und Rampenfüße behalten ihre Quellanschlüsse.20Generatorprüfungen bestehen; Gras/kleine Sträucher haben nachweislich keine Kollisionskörper.

Aktuelle Abnahme: Sheriff/Kino unabhängiger Straßen-Eintritt, Innenweg und Austritt bis aufs Gelände bestanden. Früherer37erLauf erreichte36Gebäude; dieKinokasse war durch die neue Kinohülle versperrt und erhielt daraufhin einen freien eigenen Personalzugang. Frischer Kassenlauf, durchgehender38-Stop-Rundgang, abschließende Referenzbilder, verbundene Geschosse und Paketlieferung laufen noch. Bisherige Produktion4179weiterhin unverändert.

## Umgesetzter erster Batch

- Sheriff: registrierter Zugang lag auf der Rückseite. Eingang auf die sichtbare positive-Z-Straßenfassade verlegt, breiter Boardwalk und durchgehende Rampe; native Terrainhöhe am Fuß frisch gemessen.
- Erhöhte Gebäude: unter dem Boden fehlte die Kollisionshülle. Eigene Fundamente sperren das Unterlaufen, während Tür und Rampe oberhalb frei bleiben. Polygonale Gebäude behalten ihren tatsächlichen eigenen Umriss; verbundene Obergeschosse bekommen kein fremdes Fundament.
- Kino: native Canvas-Hülle rechnerisch7,57×16,45m, Achse ca15Grad. Bisheriger eigener19m-Raum bei40Grad ragte hinaus. Eigene7,2×14,8m-Hülle bei15Grad, nördlicher Zugang, passende Sitzreihen/Leinwand und Aktionskoordinaten umgesetzt.
- Geschlossene Gebäude zeigen Innenmöbel nur in der Innenansicht. Ausdrücklich offene Gebäude dürfen ihre Ausstattung weiterhin außen zeigen. Vorher ragte die eigene Leinwand durch das Zelt.
- Lager von(-300,-705) nach(-363,-741) verlegt: ausdrücklich markiertes Feld westlich der Straße, zwischen Kino und Livery. Reale Kartensymbole35–37 und vorhandenes `val_07_props_debris01` passen zum Bereich. Position bleibt eine gestalterische Adaption, kein originaler Sollumz-Import. Alte Stelle entfernt; Vegetationsabstand am neuen Standort berücksichtigt.
- Livery-Schrift erhält eine einzige nach außen gerichtete Fläche mit expliziten glTF-Bildkoordinaten. Keine globale Spiegelung der Karte; der frühere Lagerstandort war unabhängig davon geschätzt.
- Auktion: grün/magenta Streifen bis zum konkreten CPV-Material des `val_01_aucyard_stable2.glb` verfolgt. Nur diese Runtime-Farbfläche erhält passende Holz-/Dachalbedos mit eigener Projektion. Originaldatei und Farben unverändert.
- Zusätzliche zentrale Zaunverbindungen, Tränken/Fässer/Ladung,29verschiedene Grabmarker und drei Gemüsebeete mit159Pflanzenstellen generiert. Doppelte generische Auktionshofumzäunungen werden gerade entfernt; die Zahlen sind Generierungsbestand, keine vollständige Originalobjektinventur.
- Terrainshader: sichtbarer grünerer Grasanteil, aufgehellte Erdfarben und geringere blau/schwarze Hofwirkung. Erste Bilder zeigen eine Änderung; endgültige Farbabstimmung noch in Prüfung.

## Frische Validierung und laufende Arbeit

400Clienttests und `npx pnpm -r build` bestanden. Sechs neue Außenaufnahmen ohne Shader-/Seitenfehler vorhanden. Erste unabhängige Straßen-zu-Tür-Versuche für Sheriff und Kino laufen noch. Ein-/Austritte, weitere Treppen, Engstellen zwischen neuen Zäunen, Innenraumfotos und finale lokale Paketprüfung bleiben Pflicht. Noch keinen neuen Produktionsstand ausgeliefert;4179zeigt weiterhin den alten Stand.

## Quellen und Grenzen

Maßgeblich bleiben Benutzerbilder, P1–P8,24.10.Innenansichten und `RenderGrenze.jpg`; die fiktive1926-Karte wird nicht verwendet. Sollumz-/CodeWalker-Quellcode beschreibt Achsen/Quaternion-Konventionen. Das beweist keine originale Platzierung eigener Lager, Zäune oder Beete. Originalimport-/Höhendatenlücken werden nicht durch erfundene Provenienz ersetzt. H4R-27/28/29/47 bleiben offen bis zur jeweiligen Abnahme.
