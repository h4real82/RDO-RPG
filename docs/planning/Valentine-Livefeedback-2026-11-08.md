# Valentine-Livefeedback vom 08.11.2026

[H4R-137](https://linear.app/h4real82/issue/H4R-137) bündelt die Auswertung und die vorgeschlagene Testfolge. Die 21 nummerierten Bilder stammen aus `docs/TEMP/User-Intake/Investigation/08-11-26/Straße und Smithfields Saloon`. Die Bildnummern bleiben bei Umsetzung und Wiederholungstest erhalten.

## Befunde und Abnahme

| Bild | Befund und gewünschtes Ergebnis | Prüfkriterium und Umsetzungsticket |
| --- | --- | --- |
| 1 | Vorbauten wirken verkohlt und Häuser zu ähnlich. Das Grundmovement gefällt, aber Fernziele fehlen im Rechtsklickmenü bei maximalem Zoom-out. Gewünscht ist zusätzlich eine fast egoperspektivische Schulteransicht. | Holz und Fassaden unter gleicher Beleuchtung vor/nachher vergleichen. Ein sichtbares, begehbares Fernziel lässt sich auswählen. Die Schulteransicht ist optional und hat eine zuverlässige Rückkehr zur Übersicht. H4R-124, H4R-86/94, H4R-125. |
| 2 | Alte Pferdemodelle sind neben ihren hochauflösenden Ersatzmodellen sichtbar. | Aktive Placements und Meshes am Bildstandort identifizieren. Pro vorgesehenem Pferdeplatz genau ein hochwertiges Modell, auch nach Entladen und Neuladen des Chunks. H4R-127. |
| 3 | In Fenster- und Türöffnungen ist Terrain unter der Hülle zu sehen. Ein Objekt steckt in der Straße. | Von außen zeigen die Öffnungen einen plausiblen Innenraum mit Boden. Das Straßenobjekt anhand seiner Placement-ID identifizieren und gezielt entfernen oder korrekt aufsetzen. H4R-47/93, H4R-27. |
| 4 | Falsch ausgerichtete und überlappende Stühle, Kamera zu weit weg, Tisch ohne Aktion. | Stühle zum Tisch drehen und Doppelung beseitigen. Der gezeigte Tisch hat eine eigene UNO-Oberfläche und einen erreichbaren Anker für das vorhandene Spiel `color-cards`. Nähe und Rückkehr aus dem Spiel prüfen. H4R-120, H4R-125, H4R-64/106. |
| 5 | Die Bar bleibt klein im Bild, die Regale wirken leer. | Beim Annähern lesbare Nahansicht von Figur, Tresen und Bedienung. Vorhandene Tripo-Flaschen und -Gläser als sichtbare 3D-Objekte in den Regalen prüfen. H4R-125, H4R-134. |
| 6 | Stühle stehen verkehrt herum. | Jeden Stuhl der gezeigten Sitzgruppe zum Tisch ausrichten und freie Zugänge prüfen. H4R-120. |
| 7 | Beim Annähern an das Gemälde bleibt die Kamera zu weit weg. | Bild und Spielfigur werden im erreichbaren Aktionsbereich gemeinsam gerahmt. Beim Weggehen kehrt die vorherige Ansicht weich zurück. H4R-125/126. |
| 8 | Blackjack belegt nur einen schmalen Teil der Spielansicht. | Blackjack füllt beim Start das Spielfenster. Schließen und Escape stellen Welt, Eingabe und Fokus wieder her. H4R-64. |
| 9 | Darts belegt ebenfalls nur einen Teil der Ansicht. | Darts nutzt dieselbe bildschirmfüllende Minigame-Oberfläche. Spielregeln bleiben erhalten. H4R-64/100. |
| 10 | Die Kellnerin steht unbewegt in einer zu weiten Einstellung. | Nahe, freie Sicht auf beide Figuren. Die Kellnerin wendet sich dem Spieler zu und reagiert sichtbar auf Begrüßung oder Bestellung. H4R-123/125. |
| 11 | Die Getränkekarte soll schöner und leichter lesbar werden. | Entwurf mit deutlicher Hierarchie für Getränk, Preis und Bestellen. Die Auswahl bleibt auch bei schmalerem Fenster bedienbar. H4R-69/134. |
| 12 | Der Trinkablauf zeigt einen abgedunkelten Bildschirm mit UI statt der Spielfigur beim Trinken. | Spielfigur greift das zur Bestellung passende 3D-Gefäß, führt es zum Mund und setzt es ab. Figuren-Rig, Hand-/Gefäßkontakte, Requisiten und Clips in Blender vorbereiten und in Three.js als sichtbare 3D-Szene abspielen. H4R-134. |
| 13 | Nach dem Trinken bleibt eine störende Unschärfe. | Die Welt bleibt nach dem Trinken scharf. Falls ein kurzer Effekt gebraucht wird, zuerst eine dezente Variante ohne Blur prüfen. H4R-134. |
| 14 | Bei einem weit entfernten Ziel fehlen LAUFEN und RENNEN. | Bei maximalem Zoom für ein gültiges Fernziel beide Aktionen testen. Außerhalb der Spielgrenze oder ohne begehbare Route gibt es eine verständliche Rückmeldung. Innenräume und Türzonen erzwingen weiterhin Gehen. H4R-86/94. |
| 15 | Beim Galgen stehen fragliche Props, der Absatz rechts der Straße fehlt, links wirkt die Fläche unvollständig und das Galgenholz verkohlt. | Props und Absatz lagebezogen gegen RDR2 prüfen, belegte Elemente übernehmen und Spielgeometrie kennzeichnen. Holzmaterial an einem neutral beleuchteten Vergleich prüfen. H4R-27/119/124. |
| 16 | Zaunlücken am Bahn-/Gehegebereich und dauerhaft stehender Zug. | Unbeabsichtigte Lücken schließen, Tore und Zugänge erhalten. Zug fährt auf der Schiene ein, hält kurz und fährt sichtbar wieder ab. H4R-27/127. |
| 17 | Die Figur steht im Bahnsteigvorbau und erreicht den Eingang nicht. | Vom Boden auf den sichtbaren Bahnsteig, durch die registrierte Tür hinein und wieder hinaus. Sohlen bleiben auf der Oberfläche. H4R-29/47/93. |
| 18 | Der Straßenabschnitt wirkt zu leer. | Blickrichtung und Standort aus dem Bild bestimmen, mit dem RDR2-Rundgang abgleichen und passende Details ergänzen. Laufweg bleibt frei. H4R-27. |
| 19 | Die Figur versinkt in der Treppe und kann nicht durch die Tür (HUD X −235,4 / Z −747,6). | Standort der Gebäude-ID zuordnen, Support von der Straße bis zum Innenboden messen, Hin- und Rückweg im Browser prüfen. H4R-29/47/93. |
| 20 | Die Figur steht im Vorbau und kann nicht hinein (HUD X −246,7 / Z −765,1). | Standort der Gebäude-ID zuordnen, Verandahöhe und Türanschluss korrigieren und beide Richtungen prüfen. H4R-29/47/93. |
| 21 | Friedhof mit falsch platziertem Baum, zu wenigen Grabsteinen und unvollständigem Zaun. Die Buddha-Figur soll zwischen den Grabsteinen zum Saloon schauen. | Baum, Grabreihen, Einfriedung und Zugang mit Kirchenfotos abgleichen. Die vorhandene Statue eindeutig identifizieren, im Friedhof platzieren und die tatsächliche Modellvorderseite zur Richtung des Saloon-Eingangs prüfen. Statue als bewusst gesetztes Easter Egg kennzeichnen. H4R-128. |

## Quellen und technische Anhaltspunkte

- Hauptstraße: `docs/TEMP/User-Intake/Referenzen/Hauptstraße Rundgang` zeigt Straßenverlauf und Bebauung bei Nacht. Für Holzfarben dieselbe Szene im Projekt unter vergleichbarer Tagesbeleuchtung prüfen. Den genauen Bildbezug für Galgenabsatz und leeren Abschnitt noch lokalisieren.
- Bahnhof: `Referenzen/Bahnhof/RDR2_xbFdv7UHWc.jpg` zeigt Bahnsteig und Gebäudezugang. `Referenzen/Bahnhof/RDR2_Divxfrmy0N.jpg` zeigt die Umgebung mit Zäunen.
- Friedhof: `Referenzen/Kirche/RDR2_sRYe609Xap.jpg` und `RDR2_x1CamqrLPz.jpg` zeigen Baum, Zaun und Gräber. Der Katalog `data/reference/valentine/map-completion.json` kennt `friedhof-statue.glb`; die aktive Darstellung und Ausrichtung sind separat zu prüfen.
- Smithfield’s: `Investigation/24-10-26/Innen Pläne/Smithfields Saloon/RDR2_6iMdSO3LaP.jpg` zeigt Tisch, Stühle, Holzvertäfelung und Wandbild. Weitere Fotos sind im gebäudeeigenen `interior-photo-evidence-2026-10-24.json` indiziert.
- Fernziele: `pickDestination` prüft den direkten Weg in Abschnitten bis 30 m. Für das Ziel selbst gilt die begehbare Ortsgrenze. Bei Hindernissen braucht der Spieler freie Zwischenziele.
- Saloon: UNO ist als `color-cards` registriert. Als Vollbild gilt der gesamte Spiel-Viewport. Die Getränkekarte spielt für die Bestellung einen Blender-Clip mit dem passenden Gefäß ab.

## Vorgeschlagene Umsetzung und Testfolge

1. **Spielblocker zuerst (17, 19, 20, 1/14).** Auf der aktuellen Live-Fassung Gebäude-ID, sichtbare Laufhöhe, Kollisionsquelle und Türübergang festhalten. Straße → Treppe/Rampe → Vorbau → Innenraum → Straße für alle drei Zugänge per WASD und Klickpfad abnehmen. Fernziel im maximalen Zoom-out mit LAUFEN/RENNEN testen. Gegenproben an Grenze, versperrtem Weg und im Innenraum.
2. **Kamera und Saloon-Spielrunde (1, 3–10).** Den bestehenden Überblick um eine wählbare kollisionsgeprüfte Schulteransicht ergänzen. Bei Tisch, Bar und Bild datengetriebene Nahaufnahmen aus dem erreichbaren Aktionsbereich ableiten. Eine brauchbare Außenansicht durch Fenster und Türen ist für die Nahkamera Voraussetzung. Danach Stühle/UNO und gemeinsamer Minigame-Viewport. Runde Straße → Smithfield’s → UNO/Blackjack/Darts → Escape → zurück auf die Straße abnehmen.
3. **Bar als durchgehende 3D-Szene (5, 10–13).** Erst einen kompletten Bestell- und Trinkablauf mit einem Getränk umsetzen und im Spiel prüfen. Danach die passenden Gefäße und Blender-Clips für die weiteren Getränke ergänzen. Ein gemeinsamer Ablauf verbindet Annäherung, Reaktion der Kellnerin, Bestellen, sichtbares Trinken und Rückgabe der Steuerung. Schließen und Abbruch prüfen, einschließlich einer einmaligen Kaufbuchung.
4. **Straße, Bahnhof und Friedhof (1–3, 15, 16, 18, 21).** Platzierungsfehler gezielt an ihrer Quelle beheben, Materialvarianten zuerst an wenigen belegten Fassaden testen. Danach Gelände, Zäune und Friedhof entlang der Referenzblicke abnehmen. Zug separat mit beobachtbarem Zyklus Einfahrt → Halt → Abfahrt prüfen. Die Spielgrenze bleibt maßgeblich; L22 bleibt außerhalb des Auftrags.

Der erste Umsetzungsbatch ist bewusst auf Zugänge und Fernziele begrenzt. Je Batch gelten frischer Build, gezielte Tests und Bild-/Browserbelege aus derselben Fassung. Diese Datei hält Befunde und vorgeschlagene Abnahmekriterien fest; Umsetzung und Spielabnahme folgen separat.

## Erster Batch zur Spielabnahme

- Bild 17: Das äußere westliche Bahnsteigstück hat eine eigene Lauffläche auf gemessenem Y 113,03 und ist mit dem Hauptdeck verbunden. Die Ergänzung ist als `authored-gameplay` im Bahnhofsgeschoss erfasst.
- Bilder 19/20: Die Vorbauten der Frachtstation und von Keane’s Saloon tragen die Figur jetzt an den gemeldeten Positionen. Die Anlaufpunkte vor der Tür bleiben außerhalb der Fassade.
- Bilder 1/14: Sichtbare Ziele auf einer freien direkten Route sind auch aus der Türvorzone anwählbar. Chrome bestätigte 38 m zu Fuß aus der Vorzone und 55 m im Rennen bei maximalem Zoom-out.
- Build und 694 Clienttests erfolgreich. Browserprüfung: alle drei Vordereingänge per WASD und per Türklick hinein und wieder hinaus, Bahnsteigstück separat abgelaufen, Fernziel bei maximalem Zoom-out über das Rechtsklickmenü erreicht. Lokale Bilder liegen in `data/runtime/valentine/test-artifacts/livefeedback-2026-11-08-final`.

## Schulterkamera und Smithfield’s Saloon

- Das Mausrad führt stufenlos von der Übersicht bis über die Schulter. `0` und `Home` setzen Zoom und Blickrichtung zurück. Aus den Fenster- und Türöffnungen des Saloons sind der Holzboden und die Einrichtung sichtbar. Im Raum blendet das Spiel auch die separat geladenen Außenpferde aus.
- UNO ist am vorderen Tisch spielbar. Die Stühle zeigen zu ihren Tischen, der Blackjack-Tisch ist um 180 Grad gedreht und Mäxchen hat einen eigenen Tisch. Die Tischaktionen sind von allen freien Seiten erreichbar. Darts, Poker, Klavier, Kartentische, Gemälde und Tresen haben einen Nahfokus.
- Die Gemälde an der Rückwand und am Klavier haben getrennte Aktionspunkte. Eigene Bilder werden lokal im Browser gespeichert und auf der jeweiligen Leinwand gezeigt. Der eingeklappte Musikplayer bleibt über ☰ erreichbar.
- Das Regal enthält 34 Flaschen auf zwei Böden. Zwei einzelne Gläser stehen auf der Theke. Die Modelle verwenden reduzierte Varianten der Tripo-Exporte. Der Tresen bleibt sichtbar. Die Bedienung wendet sich Besuchern zu, begrüßt sie und wischt den Tresen in Ruhephasen.
- Die neu gestaltete Getränkekarte spielt elf in Blender gerenderte Clips mit dem Cowboy und den jeweiligen Gefäßen ab. Getränke mit derselben Modellzuordnung nutzen denselben Clip. Das Guthaben wird beim Start der Wiedergabe einmalig belastet. Die Welt bleibt nach dem Trinken scharf.
- Build und 705 Clienttests erfolgreich. Chrome bestätigt Straße → Saloon → UNO, Blackjack und Darts → Lübzer-Bestellung mit einmaliger Abbuchung → Straße. Separate Browsertests bestätigen beide gespeicherten Gemälde über Seitenreloads und den 44-Pixel-Musikschalter bei laufendem Testaudio.
- Wiederholungstest unter `node scripts/e2e-livefeedback-saloon.mjs`. Lokale Aufnahmen liegen in `data/runtime/valentine/test-artifacts/livefeedback-2026-11-08-saloon`. Die Generatoren sind `scripts/prepare-saloon-shelf-props.mjs` und `scripts/render-saloon-drinks.py`.

Der separate Kartenbatch für Galgen, Zug, Zäune, Straßenumgebung und Friedhof bleibt im Plan. Das Feststecken am seitlichen Steg zwischen General Store und Smithfield’s ist als eigener Zugangsbefund offen.
