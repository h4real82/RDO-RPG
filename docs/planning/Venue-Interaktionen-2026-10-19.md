# Saloon- und Bankinteraktionen – Stand 19.10.2026

**Aktualisierung Musiklinks:** Siehe `docs/planning/Musik-Anbieter-Test-2026-10-19.md`. Die MP3-Zuarbeit ist erledigt/entfällt: Anbieterembeds und die vier Benutzerquellen sind integriert; Mixcloud/SoundCloud spielen im Browser; Suno wechselhaft (früher abgespielt, später Medienquelle gesperrt), das konkrete YouTube-Video liefert die Einbettsperre150. Der folgende Abschnitt dokumentiert auch den vorherigen direkten Audio-Piloten.

Aktiver Code: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG` (Restart). Main enthält diese Dokumentation als Übergabe, keine kopierte zweite Implementierung.

| Ort / Objekt | Einstieg und Ergebnis | Grenzen / Quelle |
| --- | --- | --- |
| Saloon, Klavier | Nahe am Klavier erscheint „Musik am Klavier“. Direkte HTTPS-Audio-URL starten/stoppen, lokale Lautstärke und Stummschaltung. Schließen lässt die Musik während des Besuchs weiterlaufen; Verlassen beendet sie. | Eigene lokale Wiedergabe, keine synchronisierte Queue, kein Spotify oder YouTube-Audioextrakt. Fehler/Buffering/Ende auch bei geschlossenen Steuerungen erfasst. |
| Saloon, grüner Tisch | Nahe am Tisch „Poker spielen“. Dekorative Karten an zwei Plätzen; echte Übungshand im Dialog. Texas Hold’em mit Check/Call/Raise/Fold/All-in und Showdown gegen einen passiven Check/Call-Partner. | Getrennte Testchips, keine Coins oder Speicherung. Stack/Blinds in der eigenen registrierten JSON-Variante. Gegenspielerkarten bis zum Showdown verdeckt; nach Fold werden keine zukünftigen Boardkarten aufgedeckt. Online-Poker bleibt H4R-74/72/88. |
| Saloon, Barkeeper | NPC an der Bar und naher Bestellbutton; Bier, Whiskey, Kaffee oder Wasser bestellen, direkte Bestätigung. | Lokaler kosmetischer Pilot. Kein Coinabzug, Buff oder neues Inventar. Host-Getränkekarte/Rollen/Sessionpersistenz bleiben H4R-69. |
| Bank, Tresen / Bankbeamter | Eigener texturierter Tresen und NPC; nahe am Schalter Inventar und Coins des angemeldeten Kontos laden; zulässige Gegenstände pro Stück verkaufen. | Authentifizierte Konto-API erforderlich. Ankaufskatalog v1: `potion_red`, 25 Coins pro Stück, ausdrücklich vorläufiger Spielwert. Andere Gegenstände werden angezeigt, aber nicht ungeprüft verkauft. |

Alle Einstiege benutzen dasselbe Gebäude-/Stockwerksregister und die vorhandene Erreichbarkeitsprüfung. Außenansicht und Veranda zeigen keine Innenraumaktion. Nur die nächste verfügbare Aktion erhält den schräg über dem Objekt platzierten Button. Die tatsächliche Buttonbreite fließt in den Abstand ein, damit längere Texte das Ziel nicht überdecken. Dialoge sperren Weltbewegung und Kamera, fangen Escape ab, begrenzen sich auf den Bildschirm und blockieren das native Kontextmenü über den vorhandenen Spiel-Guard.

## Bankvertrag

`GET /api/me/bank`: eigenes Profil und serverseitiger Ankaufskatalog, kein übergebener Accountparameter.

`POST /api/me/bank/sell`: `itemId` der Inventarzeile und stabiler `requestId`. Server ermittelt Eigentümer aus der Session, Preis aus `BankCatalog.ts`, entfernt ein Stück und bucht Coins **in derselben Transaktion**. Kontosperre und Eventvergleich verhindern parallele Doppelverkäufe, Wiederholungen und Kollisionen mit Verbrauchsevents. Ein bestehender Event kann nicht für einen anderen Gegenstand oder eine andere Aktionsart benutzt werden. Fremde Inventarzeilen, leere Bestände, ungültige IDs und ungelistete Typen werden abgewiesen. Keine Preis-/Coinwerte vom Client übernommen.

Verlorene Antwort: Der Bankdialog bewahrt denselben Auftragsbezeichner über Schließen/Öffnen innerhalb dieser Runtime. „Verkauf prüfen“ fragt denselben Auftrag nochmals an. Die Hauptmenü-Kontoansicht wird nach bestätigtem Verkauf neu geladen. Es gibt keine neue Migration, keine zusätzliche öffentliche SQL-Funktion und keine neue Clientberechtigung.

Der vorhandene lokale API-Dienst meldet aktuell `accounts: false` (19.10. geprüft). Deshalb gibt es dort noch **keinen echten Live-Bankverkauf**. Die Oberfläche zeigt einen klaren Verbindungs-/Anmeldezustand. Die Banktests verwenden lokales SQL und ausdrücklich simulierte Browserantworten, keine echten Nutzerkonten. Konto-/Auth-Einrichtung und bestehende Migrationen siehe `docs/runbooks/player-accounts.md`; keine Live-Migration in diesem Auftrag.

## Sichtbare Geometrie / Herkunft

Koordinaten, Größen und Gameplay-Kollisionen stehen ausschließlich in `data/reference/valentine/buildings/<gebäude>/floors/ground.json`; Aktionsanker ausschließlich in der jeweiligen `building.json`.

- Originale Saloon-Bar und bisherige Originaltexturen bleiben erhalten.
- Karten, NPCs und Bankschalter sind eigene vereinfachte Gameplay-Geometrie. Karten auf dem Tisch sind reine Dekoration, niemals ein Abbild privater Onlinekarten.
- Der Bankschalter und -boden verwenden die bereits vorhandenen originalen Saloon-Holztexturen auf **eigenen UVs / eigener Geometrie**. Das ist kein originales Bankmöbel.
- Original-NPC-/Bankschaltermodelle und deren Archivzuordnung sind `[FLAG: Data Missing]`. Es werden dafür keine Dateinamen geraten und kein unbekannter OpenIV-Export angefordert.

## Prüfungen / Evidenz

- Client: Handvergleich, Straßen, All-in mit kleinem Reststack, Chiperhaltung, Variantenvalidierung, Stream-URL-/Play-/Stop-/Fehler-/Disposepfade, breite Aktionsbuttons und bestehende Welt-/Kontotests.
- Server: PGlite mit vorhandener SQL-Kette; Besitz, Wiederholung, Verbrauch/Verkauf-Eventkonflikt, atomarer Rollback, konkurrierender letzter Gegenstand, leere und ungelistete Gegenstände; HTTP-Login/CSRF/Clientpreismanipulation/ungültige IDs.
- `scripts/e2e-venue-interactions.mjs`: reale HTMLAudioElement-Wiedergabe einer selbst synthetisierten WAV-Testquelle, Aktionsnähe, gesperrte Bewegung, Schließen/Raumwechsel, Bestellungen, Poker-Showdown/Mobilansicht und Bank-Antwortverlust. Browser-Bankantworten sind Testfixtures, kein Anbieterbeleg. Mit `VENUE_APP_SHELL=1` zusätzlich im App-Menü/Runtimesystem.
- Screenshots/JSON lokal unter `data/runtime/valentine/test-artifacts/venue-interactions` und `venue-interactions-app`. Keine Binärdaten in Git.
- Bestehende Zugangs-/Produktionsregressionen und Pflichtbuild werden beim Abschluss frisch protokolliert.

Technische Primärquellen: [HTMLMediaElement.play](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play), [Media-Fehler](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/error_event). Die UI wartet auf die Wiedergabeantwort und behandelt Ablehnungen. Datenzugriffe bleiben hinter der vorhandenen Serverautorisierung; [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) wurde als bestehende Grenze berücksichtigt, keine neue Livepolicy gesetzt.

Linear: H4R-69, H4R-70, H4R-74, H4R-89; gemeinsame Nähedarstellung H4R-95, Einrichtung H4R-47. Die übergeordneten Aufgaben bleiben offen, solange ihre Multiplayer-/Provider-/Trophäenabnahme fehlt.

## Abschlussnachweis 19.10.2026

- **174 Client-Tests in 47 Dateien bestanden**, inklusive breiter Aktionslabels und der konfigurierten Pokerübung.
- **8 Kontoserver-Tests bestanden** (Accounts + HTTP), inklusive echter lokaler SQL-Transaktionen, Konkurrenz und Rollback. Supabase-Providerantworten in diesen Tests sind bewusst simuliert.
- **`npx pnpm -r build` bestanden**; vorhandene Vite-CJS-/Bundlegrößenhinweise bleiben Warnungen.
- **Katalogprüfung bestanden:** 31 Gebäuderecords, 13 Spiele, 2 tatsächlich registrierte lokale Varianten (Darts/Poker). Das ist keine Abnahme aller 31 Innenräume.
- **Saloonroute bestanden:** alle drei Verandatreppen, Tür, Darts-Bedienung und diagonaler Button, Rotation, mobile Ansicht, Rückweg durch den Ausgang; keine Browserfehler.
- **Bankroute bestanden:** Treppe/Tür, aktiver Innenraum, Rückkehr nach draußen; keine Browserfehler.
- **Venue-Test im App-Menü bestanden:** Klavier mit tatsächlich abgespielter synthetischer 60-Sekunden-Audioquelle, Musik läuft vor Raumwechsel noch und wird dort explizit beendet/URL freigegeben; kosmetische Bestellung; Poker bis Showdown; mobile Dialogbegrenzung; Bank mit HTTP-Fixture und Antwortverlust, identische Wiederholungs-ID, genau eine Buchung; klarer gesperrter Dienstzustand. Kein Streamanbieter-/Livekonto-Nachweis behauptet.
- **Produktionsmenü auf 4180 bestanden:** ohne DEV-API, keine Straßen-Darts, natives Kontextmenü in Welt/Systemmenü unterdrückt, Fortsetzen/Mobilansicht.
- Frische unabhängige Codeprüfung: ein All-in-Reststackfehler gefunden, mit Regression behoben; anschließende Prüfung ohne weitere P1/P2-Befunde.

Die Vorschau auf `http://127.0.0.1:4180/` liefert den neuen Build aus. Eine bereits geöffnete alte Spielsession muss für die neue Version neu geladen werden. Die benötigte eigene HTTPS-Audioquelle und Kontoeinrichtung stehen präzise in `docs/planning/Zuarbeit-Saloon-Bank-2026-10-19.md`.
