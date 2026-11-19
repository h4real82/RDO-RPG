# Poker – Evoplay-orientierte Tischansicht

Stand 28.10.2026 · [H4R-74](https://linear.app/h4real82/issue/H4R-74)

## Benutzerfreigabe

Der Benutzer hat den sichtbaren spielbaren Stand am 28.10.2026 mit „perfekt“ freigegeben. Das gilt für die aktuelle Poker-Optik. Die vollständige Mehrspieler-/Coin-Abnahme des Issues bleibt offen.

## Referenz und Umsetzung

Alle vier Galerie-Screenshots der [Evoplay-Seite](https://evoplay.games/game/texas-holdem-poker-3d/) wurden geöffnet und visuell geprüft: [1](https://evoplay.games/wp-content/uploads/2021/03/1-33.webp), [2](https://evoplay.games/wp-content/uploads/2021/03/2-33.webp), [3](https://evoplay.games/wp-content/uploads/2021/03/3-29.webp), [4](https://evoplay.games/wp-content/uploads/2021/03/4-13.webp).

Übernommene Gestaltungsmerkmale: bildfüllender perspektivischer grüner Filztisch; räumliche Karten und Chipstapel; warmer Materialcharakter, Leder und Messing; Cowboyhut, Uhr, Holster und Kartenhalter am Rand. Eigene Gestaltung ohne kopierte Referenzassets. Bankspiel, Ante-/Flop-/Turn-/River-Pflichteinsätze, Auszahlungsquoten, EUR und Casino-Regeln der Referenz werden nicht übernommen.

Technik: feste Kamera; eigene generierte Tisch-/Dekorationsgrafik als Hintergrund, darüber live gerenderte Three.js-Karten und Chipkörper mit Licht, Schatten und Austeilanimation. Die Hintergrunddekoration ist ein Bild und kein frei drehbares 3D-Modell. Kartenflächen und Chipmuster werden im Code erzeugt. Kein Dauer-Renderloop im Ruhezustand; Resize, Reduced Motion, Ressourcenfreigabe und lesbarer Karten-Fallback sind berücksichtigt.

Aktiver Code im bestehenden Restart-Checkout `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`, unter `apps/client/src/game/minigames/poker/`: `definition.ts`, `PokerScene.ts`, `Poker.css`, `PokerView.ts`, `PokerRules.ts`. Hauptcheckout-Code und fremde Änderungen wurden nicht überschrieben. Einbindung über bestehenden MinigameRegistry-/Host-Loader; scoped Runtime-Mount in Vite. Spielbar unter `http://127.0.0.1:4189/minigame-grafikbestand-20261027.html`, Schaltfläche Poker.

## Regeln und Grenzen

Lokale Heads-up-Übung gegen den vorhandenen passiven Check/Call-Bot. 1.000 getrennte Übungschips und Blinds 5/10 entsprechend der dokumentierten Planung; keine Wallet-Reservierung/Auszahlung mehr an diesem Bot-Tisch. Expliziter Neustart mit 1.000 Chips, Bot füllt bei leerem Stack zwischen Händen auf. Nicht mitgegangene All-in-Anteile werden im Heads-up zurückgegeben. Render-Snapshots enthalten nur öffentliche Gemeinschaftskarten und geben gegnerische Karten erst beim Showdown frei; nach Fold bleiben sie verdeckt.

Offen: 2–6 Plätze/Bot-Konfiguration, private Sessions/Zuschauer, serverautoritatives vollständiges No-Limit-Poker und menschliche Coin-Tische. Der lokale Bot-Kern hat vereinfachte Setzrunden und einen festen Spieler-Small-Blind; er ist keine vollständige Umsetzung der freigegebenen Multiplayer-Designkarte. Kleine Bildschirmansicht und WebGL-Ausfallpfad sind implementiert, in diesem Durchlauf nicht separat visuell abgenommen. Bereitstellung des lokalen Runtime-Bildes auf anderen Hosts bleibt gesonderte Asset-Verteilung.

## Assetherkunft

Bildgenerierung am 28.10.2026, eigene originale Saloon-Tischkomposition ohne übernommene Evoplay-Bilddateien. Erzeugte Quelle: `C:/Users/h4rea/.codex/generated_images/01a15158-e086-7190-acd1-02300c5e5bf7/exec-3552c176-9be0-447b-aec4-c7b5bdbf5abb.png`. Projektkopie im Restart-Checkout: `data/runtime/minigames/poker/saloon-table-v1.png`. Lokales ignoriertes Runtime-Asset; kein binäres Asset zu Git hinzugefügt. Beim Build bleibt der Runtime-Pfad absichtlich extern und wird lokal über Vite bedient.

## Prüfung

- 14/14 Tests grün: PokerRules, PokerView, vorhandene PokerCoins-Hilfstests und MinigameRegistry. Die Wallet-Hilfstests belegen keine produktive Poker-Coin-Integration.
- `npx pnpm -r build`: erfolgreich, Exit 0. Hinweise zu externen lokalen Runtime-Bildern, bestehender Bundlegröße und Vite-CJS, keine Buildfehler.
- Browser: Start mit verdeckten Gegnerkarten, Mitgehen zum Flop, sichtbarer Showdown mit korrekter Straße und 2.000 Chips beim Gewinner beobachtet; Benutzer spielte während des Testlaufs weiter und gab die Optik frei. Turn/River/Fold/Mobilansicht wurden nicht zusätzlich manuell durchgespielt; Regel-/Sichtbarkeitstests decken die benannten Abläufe ab.
- [Freigegebener Screenshot](../../../../../docs/planning/evidence/poker-evoplay-2026-10-28/02-showdown-freigegeben.png).
