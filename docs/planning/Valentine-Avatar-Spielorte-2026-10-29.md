# Cowboy und Minigame-Einstiege – 29.10.2026

Benutzerauftrag: Die Kugel in Valentine durch einen Cowboy ersetzen und spielbare Minigames an echte Orte anbinden. Lokale Umsetzung im Restart-Worktree, keine GitHub-Veröffentlichung.

## Umsetzung

- Standardspieler: vorhandenes `cowboy-01/model.glb`, Western Cowboy (Rigged), human being/stevedaman, CC BY4.0. Originaldatei/UVs/Albedo unverändert. Modell auf1,8m Körperhöhe normalisiert, Füße auf die vorhandene logische Laufhöhe gesetzt. Keine Avatar-Geometrie in die Spielkollision aufgenommen.
- Der vorhandene `mixamo.com`-Clip enthält nur einen Zeitpunkt. Ruhepose mit gesenkten Armen und leichte Laufbewegung sind eigene prozedurale Rig-Anpassungen. Drehung folgt tatsächlichem Bewegungsvektor; keine behauptete importierte Lauf-/Rittanimation. Ein Cowboy-Ersatzmodell bleibt bei Ladefehlern sichtbar; späte Loads nach Dispose werden freigegeben.
- Sechs neue zentrale authored-gameplay-Aktionen; bestehende Spielpunkte und Spielregeln bleiben erhalten. Alle12 aktuell spielbaren Game-IDs besitzen jetzt mindestens einen passenden gültigen Gebäudeanker. Die fünf nur geplanten Katalogeinträge sind weiter nicht verfügbar.

| Ort | Neue Einstiege |
|---|---|
| Zweiter Saloon / Keane’s | Western UNO, Faustkampf |
| Büchsenmacher | Bogenschießen |
| Sheriff & Gefängnis | Duelltraining |
| Livery-Stall | Cross Golf, Valentine Kart |

Smithfield’s behält Darts/Poker/Blackjack/Wettsaufen; Keane’s Schnautz31 und der Stall den bisherigen Pferdehändler. Escape-Menü bietet `Minigames & Spielorte` zur Orientierung sowie `Cowboy · Modellnachweis`. Hauptmenü-Credits bleiben erhalten.

## Technische Quellen

- Sichtfigur und Lifecycle: `apps/client/src/game/player/CowboyAvatar.ts`, integriert in vorhandenen Runtime-Frame. Keine zweite Render-/Simulationsschleife.
- Aktionen: jeweilige `data/reference/valentine/buildings/<id>/building.json`; reproduzierbar über `scripts/connect-playable-minigames.mjs`. Keine Regeln oder Varianten in Gebäude-Dateien dupliziert.
- Torso statt Kugelmittelpunkt ist Ziel des Kamera-Verdeckungsrays. Boden-/Treppen-/Wandkollisionen und MovementController unverändert.

## Prüfstand

455 Clienttests98Dateien und Gesamtbuild grün. Sechs tatsächliche WASD-Wege vom äußeren Gelände durch vier Gebäude zu den neuen Aktionspunkten: richtiger Floor/Höhe, richtige importierte Spiele, Schließen/Wiederöffnung und zurück hinaus, ohne spätere Positions-/Kontextschreibvorgänge. Golf/Kart ohne früheren Terrainladefehler. Fünf verbundene Stockwerkswege mit Cowboy frisch bestanden. Individuelle Avatarprobe: ca.0,9m tatsächlicher Weg, Blickrichtung stimmt mit Bewegung überein (Skalarprodukt ca.0,9999), Wechsel Lauf/Ruhe; Bilder tatsächlich betrachtet. Quellenmodell und Credits aus vorhandenem Quellenregister.

Finale45/45 Zugangsprobe mit Cowboy bestanden. Lokale Lieferung r17 auf4179 und in beiden Main-Startern aktiv. Produktionsprobe einschließlich geladenem Original-Cowboy, Spielortübersicht, Modellnachweis, Zoom/Orbit/Menü und mobilem Layout ohne Fehler/404/DEV-API bestanden. Alle403 vorherigen Runtime-Dateien bytegleich Worktree/r16/r17; Cowboy zusätzlich per Quellenregister-/HTTP-SHA geprüft. Keine Gesamtmap-, vollständige Spielregel-/Wallet-/Mehrspieler- oder AAA-Animationsabnahme.

Belege: `data/runtime/valentine/access-2026-10-29/avatar-activities/`, Geschossprobe `wasd-floors/avatar-r17/`. Linear: H4R-64 (örtliche Aktivitäten) und H4R-97 (Cowboy); beide bleiben bei noch offenen Gesamtkriterien In Progress.
