# Valentine – spielbarer Nachtschnitt, 18.10.2026

Umgesetzt im aktiven Restart-Arbeitsstand, nicht in den älteren Main-Renderer übertragen. Vorschau: http://127.0.0.1:4180/ (nach Neuladen).

## Neue Bedienung

| Eingabe | Wirkung |
| --- | --- |
| WASD | Laufen relativ zur aktuellen Kamera |
| Linksklick auf Boden | Bis zu 30 Meter auf vollständig geprüftem direktem Weg laufen |
| Linksklick auf nahen aktiven POI | Verfügbare Interaktion starten |
| Kurzer Rechtsklick | Kontext mit erreichbarem Laufziel und verfügbaren nahen Aktionen |
| Rechtsziehen | Kamera drehen; löst weder Laufziel noch Kontextaktion aus |
| Q / E | Kamera links / rechts drehen |
| F | Nahen Ort benutzen; ersetzt die frühere E-Interaktion |
| Mausrad / + / − | Zoomen |
| 0 | Zoom und Kamerarichtung zurücksetzen |
| Escape | Obersten Dialog schließen; anschließend Systemmenü |

Klickbewegung besitzt noch keine Umgehungsnavigation. Wände, fehlender Boden und Ortsgrenze werden vor dem Loslaufen geprüft. Bei Hindernissen erklärt ein schließbarer Dialog den Grund; Zwischenziele bleiben möglich. Tastatur, Modal, Blur, Recovery und verlorener Pointer unterbrechen ausstehende Weltgesten/Laufziele.

## Issue-Matrix

| Issue / Asset | Location / Tile | Known Source / Asset-Name | Priority | Implementierungsschritt |
| --- | --- | --- | --- | --- |
| H4R-29 / H4R-47: Gras und Schwelle in Bank | Straßenfront gegenüber Smithfield’s | `val_bank.glb`, Placement `valentine:6d4672cf966268e0`; Boden/Wände/Rampe ausdrücklich `authored-gameplay` | P1 | Pilot integriert: Holzboden bei Y117,82, 2,8m freie Tür, 3,2m breite Rampe; detaillierte Original-Boden-/Kollisionsrolle für diese Platzierung ersetzt |
| H4R-86: Maus und Achsdrehung | Welt-Canvas | Eigene Steuerung, echte geladene Boden-Dreiecke | P1 | Klickweg, Rechtsklick/Drag-Trennung, Q/E, kamerabezogene Bewegung und F integriert |
| H4R-91: kleines Valentine-Spiel | Vor Smithfield’s Saloon, Reichweite 5m | `val_03_saloon_ext.glb` als Ortsbezug; Scheibe und Regeln eigene Gestaltung | P2 | Lokale Darts-Übung integriert; sechs Würfe, 50/25/10/0 Punkte, schwankendes Fadenkreuz, Maus/Pfeiltasten/Leertaste, Neustart und Rückkehr |

Die Bank dient als begrenzter Pilot. Andere Häuser behalten vorerst ihre bisherige Kollision. Bank-Rück- und Seitenwände bleiben undurchlässig; kein globales Durchlaufen von Häusern. Figur bleibt auch bei überlagerter Quellgeometrie sichtbar. Der dekorative Wald bleibt gesperrt; L22 bleibt ausgeschlossen.

Darts ist eine lokale eigene Zielübung, kein offizielles 501-Regelwerk. Keine Coins, Einsätze, Ergebnis-Speicherung oder Multiplayer-Anbindung. Weitere geplante Aktivitäten bleiben getrennte Aufträge.

## Prüfungen und Grenzen

- 128 Client-Tests in 27 Dateien bestanden; darunter Gestenabbruch, kamerabezogene Richtungen, niedrige Bildrate/kleiner letzter Schritt, sechs Würfe/Wertungsgrenzen, Rampen-Aufstieg und Wände.
- `npx pnpm -r build` bestanden. Bestehende Vite-CJS-/Bundlegrößenhinweise bleiben.
- `scripts/e2e-night-playability.mjs` bestanden: Q/E und Rechtsziehen, Linksklick, Kontext-Schließen, Bankrampe hinein per Klick und hinaus per Tastatur, Darts-Runde/Neustart/Modalbewegung/Escape/erneutes Öffnen, Desktop und 390px Breite. Keine Browserfehler.
- `scripts/e2e-night-production.mjs` bestanden auf Port4180: echter Produktions-Einstieg, kein DEV-API im Build, Darts-Wurf/Schließen/Systemmenü/Fortsetzen/erneutes Öffnen, vollständig sichtbare Desktop-Karte und schmale Ansicht. Keine Browserfehler.
- Eingaberegression `e2e-input-guards`, Phase `night-final`:12/12 bestanden; F/Modifier/IME/Textfelder/Modal/Fokus, abgehängte Szene, unbekannter POI und Erholung nach gezielt injizierten HUD-Fehlern geprüft. Keine unerwarteten Browserfehler.
- Abschließende serielle App-Regression `e2e-app-concept`:10/10 Lebenszyklen, Solo, F-POI/Fokus, Systemmenü, wirksame Auflösungsreduktion und verspäteter Ladeabbruch bestanden, keine unerwarteten Browserfehler. Ein durch parallelen Build/Dev-Neuladen unterbrochener Vorlauf zählt nicht als Abnahme.
- Unabhängiges Review: vier konkrete Fehler behoben und nachgeprüft (Schließen-Button, analoger letzter Laufschritt, Rampen-Klickziel, gezeichnete gegenüber gewerteten Darts-Ringen). Zusätzlich alte globale Dialog-CSS eingegrenzt.
- Lokale Browser-Evidenz: `data/runtime/valentine/test-artifacts/night-playability/`. Software-GPU; keine verlässliche FPS-Aussage für den Nutzerrechner. Keine vollständige Map-/Route-/Multiplayer-Abnahme.

## Nächste interne Aufgaben

1. Vereinfachte Innenräume/Zugänge auf Saloon und Hotel ausweiten, jeweils Boden, sichtbare Öffnung und einzige Kollisionszuständigkeit zusammen prüfen.
2. Weitere Bank-Fassaden-/Rampe-Ansichten prüfen und das Eingangszeichen gestalterisch verfeinern; Einrichtung erst danach.
3. Klickbewegung bei Bedarf um echte Hindernisumgehung erweitern. Aktuell bewusst nur geprüfte direkte Wege.
4. Darts später an gemeinsamen Aktivitätskern anschließen; erst dann Mehrspieler und serverseitige Ergebnisse separat abnehmen.
5. Poker bleibt erste größere Aktivität gemäß Benutzerpriorität; Bar/Musik und Kino folgen ihrem vorhandenen Fahrplan.

## Benötigte Zuarbeit

**Aktuell nichts.** Keine weiteren Fotos, OpenIV-Exporte oder Tests erforderlich. Gelieferte Quellen bleiben als erledigt erfasst. Falls später eine konkrete Datei fehlt, folgt ein separater Auftrag mit Originalnamen, Archivpfad, Exportformat, absolutem Zielordner und Erfolgskontrolle.


## Fortsetzung: Smithfield’s Saloon

Nach „weiter“ wurde auch `val_03_saloon_ext.glb`, Placement `valentine:7cbd24eb143b9ee6`, auf vereinfachte Spielgeometrie umgestellt. Außenhülle und Verdeckung bleiben erhalten, detaillierte Original-Boden-/Kollisionsrolle wird gezielt ersetzt. Eigener Holzboden Y117,35, 3,2m Eingang und flache Rampe. Raumabmessungen sind gestalterische Näherungen und keine rekonstruierten Originalräume.

Darts ist jetzt auch im Innenraum verfügbar. Eine eigene verortete Schaltfläche „Darts · F“ startet das Spiel; F und Kontext bleiben möglich. Ein Klick auf den sichtbaren Boden bleibt ein Laufbefehl und wird nicht durch die transparente Saloon-Dachgeometrie als Spielstart abgefangen.

Frische Prüfung:129 Clienttests in28 Dateien bestanden; Pflicht-Build bestanden. `e2e-saloon-interior.mjs` bestanden: vom ursprünglichen Straßenstart perW hinein, auf dem eigenen Boden stehen, innen perLinksklick laufen ohne Dialog, Darts-Markierung anklicken/Wurf/Bewegungssperre/Schließen, perS hinaus; Seitenwand bleibt blockierend, Bankrampe weiterhin frei. Keine Browserfehler. Screenshots/JSON unter `data/runtime/valentine/test-artifacts/saloon-interior/`. Unabhängiges Review nach Behebung der Klick-Abfangung ohne weitere wichtige Befunde.

Nächster Gebäude-Pilot ist das Hotel. Möblierung bleibt bewusst sparsam/später; die gesamte Map ist noch nicht abgenommen. Keine neue Zuarbeit nötig.
