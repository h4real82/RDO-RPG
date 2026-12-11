# Gemini-Minispiele in Valentine

28.10.2026 · [H4R-106](https://linear.app/h4real82/issue/H4R-106)

## Eingebundener Stand

Aktiver, getesteter Code: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`. Die Originale unter `D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Mini Game` bleiben unverändert; Quell-Hashes und reproduzierbare Transformationen sind dokumentiert. Bestehende Poker-/Darts-Überarbeitungen und das separate Pferderennen bleiben erhalten. Keine Commits, Pushes, Live-Migrationen oder Coin-Anbindung vorgenommen.

| Spiel | Einbindung |
|---|---|
| Valentine Archery | Originales 3D-Bogenduell mit Menüs, Pfeiltypen, Upgrades, KI und Audio. Gemeldete falsche Pfeilrichtung für Spieler/Gegner korrigiert. |
| Valentine Blackjack | Originaler räumlicher Saloon-Tisch mit Strategiehilfe, Kamera, Einsätzen und eigenem Export-Spielgeld. |
| Valentine Boxing | Originaler Brawler mit Figurenwahl, Ligen, Upgrades und Kampfablauf. |
| Valentine Duell | Originales Artillerie-Duell mit Waffen, Wind, Terrain und KI; neu als `duel` registriert. |
| Valentine Kart | Originale Drift-/Power-up-/Kart-Mechanik auf tatsächlichem Projekt-Valentine, mit allen fünf Bildkursen. Neu als `valentine-kart` registriert. |
| Valentine Golf | Originale Schwung-, Schläger-, Spin-, Vorschau- und Ballmechanik auf Projekt-Valentine mit allen 19 eingezeichneten Abschlägen/Zielen; bestehende `mini-golf`-Einbindung ersetzt den alten Zählerdialog. |

Start über den vorhandenen Spielekatalog oder [lokale Modulvorschau](http://127.0.0.1:4189/minigame-grafikbestand-20261027.html). Vorhandene Archery-/Blackjack-/Boxing-Varianten-IDs bleiben stabil. Alle Importe besitzen einen getrennten iframe-Lifecycle mit Schließen/Escape, Fokus- und Input-Isolation. Gemeinsame Spiel-Coins werden nicht gelesen oder verändert. Eigenes Spielgeld/Upgrades der Exporte bleiben als solche im eingebetteten Übungsspiel. Mehrspieler-/Serverautorität ist nicht durch einen HTML-Export hergestellt.

## Die tatsächliche Karte und die Markierungen

Alle 24 JPGs wurden visuell geprüft und gegen RenderGrenze registriert; maximaler gemessener Bild-Eckversatz 0,01149 Pixel. Die bestehende Welttransformation wird übernommen. Ihre konservative kombinierte Positionsunsicherheit bleibt rund 3,72 m; die Bilder liefern keine Vermessung auf Zentimeter. Die resultierende Spielgeometrie ist ausdrücklich `authored-gameplay`.

`data/reference/minigames/valentine-courses/courses.json` enthält fünf geschlossene Kurse mit allen gelben Begrenzungen, roten kurzen Startlinien, **44 Power-ups**, **24 Boosts** und **19 Tee-/Cup-Paaren**, einschließlich Original-Pixelkoordinaten und Quellenhashes. Die große rote Umrandung ist die Kartengrenze. Strecke 5 ist nach ausdrücklicher Benutzerentscheidung frei verzweigt; nur gemeinsame Kontrollpunkte und gerichtetes Überqueren der Startlinie zählen für die Runde. Numerische Prüfungen decken vollständige Kurslinien und alle Marker ab; die zusätzliche innere Insel wird erhalten.

Kart und Golf laden denselben promovierten Weltmanifest-/GLB-Bestand, Materialaufbereitung, höchsten sichtbaren LOD und kanonischen Vier-Layer-Bodenshader wie die Hauptkarte. Lokaler Render-Ursprung `(-300,120,-780)` ändert die Weltkoordinaten der Konfiguration nicht. Geländehöhen, sichtbare Gebäude und Hindernistreffer werden an die Spiele angebunden. Keine exportierte Fantasie-Valentine-Kulisse läuft zusätzlich.

Der vorhandene Terrain-GLB hat Lücken, beispielsweise bei `(-368.5,-581)` am südwestlichen Kurs. Die Minigames ergänzen ausschließlich fehlende Flächen aus dem bereits bestehenden kanonischen `loadGameplayHeight`-/`meadowWeight`-Verfahren des Projekts. Ein reproduzierbares 1-m-Raster mit 227.968 Punkten und 110 Eingangs-Hashes liegt in `terrain-support.json`. Sichtbare Ergänzung und Support nutzen identische Werte; bestehende Map-GLBs werden nicht verändert. Diese Ergänzung ist eine eigene, aus der Projektkonfiguration abgeleitete Spieloberfläche, keine Behauptung zusätzlicher Originaldaten. Maximale Rasterabweichung an 1.661 Kurs-/Markerpunkten 0,187 m; am gesonderten scharfen Grading-Prüfpunkt rund 1,01 m gegenüber der analytischen Funktion. Das Raster ist dort die bewusst vereinfachte gemeinsame sichtbare/physische Oberfläche.

## Rückmeldungen aus dem laufenden Test

- Karts auf **55 %** skaliert, Kollisionsabstände und Startaufstellung passend verkleinert. Nach Benutzerfeedback „jetzt viel zu langsam“ mittlere Abstimmung: Fahrergrundtempo auf **40 %**, Beschleunigung auf **24 %** des Exports; normal etwa 80 km/h, Boost etwa 95 km/h. Bremsen und Rückwärtsfahrt entsprechend begrenzt, eigene Tachoanzeige zeigt m/s × 3,6. Charakterunterschiede bleiben relativ erhalten.
- Boost-Grafik um ihre erforderliche halbe Drehung korrigiert: die gezeichnete Spitze zeigt für alle 24 Marker in dieselbe Richtung wie die Boost-Prüfung. Die konkrete Three.js-Euler-Transformation ist getestet.
- Archery: die Modellspitze zeigt lokal nach −Z; `lookAt` richtet dagegen +Z aus. Nur die Flugausrichtung korrigiert, ohne Treffer-/Flugphysik zu ändern. Regression prüft das tatsächliche r128-Modell und den tatsächlichen Flugcode bei Spieler, Gegner, Wind und Sinkflug.
- Nicht mit Terrainhöhe mitgeführte Kart-Gefahren korrigiert. Rangfortschritt zwischen Kontrollpunkten ist kontinuierlich; Zielnähe allein zählt nicht als Zieldurchfahrt.

## Reproduktion und Prüfgrenzen

Im Restart-Checkout:

1. `node scripts/prepare-gemini-minigames.mjs` – die vier weitgehend unveränderten Exporte; siehe dessen dokumentierte Vendor-Optionen für Abhängigkeiten.
2. `python scripts/intake-minigame-courses.py` – Zeichnungen auswerten und registrieren, OpenCV/NumPy erforderlich.
3. `node scripts/prepare-minigame-terrain-support.mjs` – bestehende Terrainfunktion sampeln.
4. `node scripts/prepare-gemini-map-games.mjs` – Kart/Golf samt Three.js-/Kartenadapter erzeugen; Terrainshader wird direkt aus seiner kanonischen Projektfunktion kompiliert.
5. Gezielte Vitest-/Generatorprüfungen und Pflicht `npx pnpm -r build`.

Quellen-/Vendor-Provenienz: `data/reference/minigames/imported/` und `data/reference/minigames/valentine-courses/`. Runtimekopien: `apps/client/public/minigames/gemini/`; die originalen GLBs/Texturen werden aus dem vorhandenen ignorierten Runtime-Bestand geladen, nicht neu zu Git hinzugefügt.

Browserbelege unter [evidence/gemini-minigames-2026-10-28](evidence/gemini-minigames-2026-10-28/): Blackjack ausgeteilt, Archery getroffen, Duell abgefeuert, Boxing bis Kampfeinleitung gestartet, Kart gefahren/Boost ausgelöst und Golf-Loch 19 gewählt/Schlag ausgeführt. Öffnen und Escape-Schließen der Import-Frames geprüft. Dies ist ein Integrations-/Spielbarkeits-Smoke-Test; kein vollständiger Durchlauf jeder Liga, aller 19 Löcher oder jeder Drei-Runden-Partie und keine Mehrspielerabnahme.

Offene Entscheidungen: Par-Werte der 19 neuen Löcher sind zunächst ausdrücklich vorläufig mit 4 angesetzt, da die Zeichnungen keine Par-Vorgabe liefern. Neue Karten-, Kurs- und Balanceoptik braucht nach den obigen Benutzerkorrekturen die weitere praktische Abnahme. H4R-106 bleibt dafür offen.
