# Musiklinks am Saloon-Klavier – Anbieterprüfung 19.10.2026

## Ergebnis für die gelieferten Links

| Anbieter | Konkrete Quelle | Ergebnis im Browser |
| --- | --- | --- |
| YouTube | `4hVdpAk-K3E`, Aio Live Set @ Südpol Hamburg 16.05.2020; mit `RD4hVdpAk-K3E` und ausdrücklich auch als Einzelvideo geprüft | Offizielle IFrame-API liefert **150**. Laut API entspricht dies 101: Der Eigentümer erlaubt keine Einbettung dieses Videos. Der Player zeigt die Sperre und den Ausweichlink zu YouTube. Kein erfolgreicher In-App-Ton für diese konkrete Video-ID behauptet. |
| Mixcloud | `https://www.mixcloud.com/h4real/hear-the-beauty/` – Hear the Beauty | **Tatsächliche Wiedergabe nachgewiesen**, fortschreitende Position und nicht pausierter Player über offizielle Widget-API. |
| SoundCloud | `https://soundcloud.com/aio-music/mystic-creatures-festival-2026-mystic-ground-dj-set` | **Tatsächliche Wiedergabe nachgewiesen**: nativer Play-Klick, fortschreitende Position, `isPaused=false`. |
| Suno | `https://suno.com/s/0iq6xnxi2vxV6GYq` → `https://suno.com/song/d3dea5eb-2c97-4676-9d90-766edb369aae` – Free Drich Scherz (FZEFRZ) | **Wechselhaft, aktuell eingeschränkt.** Im frühen Lauf tatsächlich abgespielt (`currentTime>1`, nicht pausiert, kein Fehler). Beim erneuten Lauf am Morgen: Audioquelle `studio-api.prod.suno.com/api/forbidden`, Medienfehler4 auch nach Play. Daher keine verlässlich funktionierende In-App-Wiedergabe zugesagt. Der Player nennt die beobachtete Sperre und behält den vom Benutzer gelieferten Original-Sharelink als externen Ausweichweg. |

Die vom Benutzer gelieferten öffentlichen Share-/Tracklinks genügen. **Eine direkte MP3-Adresse wird dafür nicht mehr benötigt.** Trackingparameter werden für die Einbettung entfernt; YouTube-Video und mitgegebener Mix bleiben erhalten. „Einzelvideo testen“ ändert den Mix-Link nur nach ausdrücklichem Klick. Für den gelieferten Suno-Kurzlink ist die oben im echten Browser bestätigte Weiterleitung hinterlegt; andere unbekannte Kurzlinks werden nicht geraten, sondern benötigen die vollständige `/song/`-Adresse.

## Bedienung in der Vorschau

1. Im Saloon zum Klavier gehen und „Musik am Klavier“ öffnen.
2. Eine der vier beschrifteten Quellen auswählen oder einen Musik-Link einsetzen und „Player öffnen“ wählen.
3. Im eingebetteten Anbieterplayer auf **Play** drücken. Lautstärke, Pause und ggf. Position werden über dessen native Bedienelemente gesteuert.
4. „Zurück zum Raum“ verkleinert die Steuerung. **Derselbe IFrame** bleibt sichtbar im kleinen Player stehen; er wird beim Verkleinern nicht umgehängt oder neu geladen. „Steuerung öffnen“ vergrößert ihn wieder. Darts/Poker erhalten Platz neben bzw. unter dem Musikplayer.
5. „Musik stoppen“, Verlassen des Saloons, Systemmenü oder versteckter Browser-Tab beendet den Anbieter-IFrame. Es läuft kein verdecktes YouTube-Video weiter. Bei Fokus im fremden Anbieter-IFrame ist die sichtbare Schaltfläche „Zurück zum Raum“ der sichere Schließweg; die Anwendung kann dessen Tastaturereignisse nicht übernehmen.

Die Spielsteuerung pausiert während der großen Musikansicht. Der kleine sichtbare Player erlaubt die Rückkehr zum Spiel. Bei direktem Audio bleibt die bisherige eigene Start-/Lautstärke-/Mute-Steuerung verfügbar. Anbieterembeds nutzen ihre echten nativen Lautstärkeregler; es gibt keinen scheinbar wirksamen gemeinsamen Slider für fremde Player.

## Technische Umsetzung

- `apps/client/src/game/venues/MusicSource.ts`: HTTPS-/Host-/ID-Prüfung, Normalisierung, vier Quellbeispiele, belegte Suno-Weiterleitung; keine beliebige HTML-Einbettung.
- `MusicPlayer.ts` / `MusicPlayer.css`: sichtbarer Player, große Ansicht / kompakte Ansicht ohne IFrame-Neuladen, Fokus-/Eingabeschutz, Stilllegen bei Verlassen/Menü/Hidden/Dispose, Anbieterwechsel mit Generation und Listener-Abbruch, externe Recoverylinks.
- `YouTubeBridge.ts`: offizielle IFrame-API zur Fehlerrückmeldung. Fehler150 wird gezielt erklärt; bei nicht geladener SDK wird kein laufender Ton behauptet. Alte asynchrone Antworten können keinen beendeten Player wieder erzeugen.
- `VenueActivities.ts` und `ValentineRuntime.ts`: vorhandener Gebäude-/Aktionspfad bleibt zuständig; Öffnen der Musik aus dem kleinen Player schließt ein eventuell noch offenes lokales Minigame sauber.
- Kein Backend-URL-Proxy, kein Audioextrakt, kein Download/Hosting der Nutzermedien, keine neuen API-Schlüssel oder Drittanbieterabhängigkeiten.

Der Musikplayer bleibt über dem Darts-Backdrop (`11010` gegenüber `11000`), dessen Fläche zuvor den weiterlaufenden IFrame verdeckte. Die konkrete Regression wurde zuerst mit `elementFromPoint` nachgewiesen und nach der Korrektur auf Desktop und Mobilansicht geprüft. Zusätzlich reserviert der Dialoglayout-Raum Platz für den Player; es handelt sich nicht um eine unzugängliche Überlagerung der Spielkontrollen.

## Validierung und genaue Grenzen

Browser plugin nicht verfügbar; deshalb das vorhandene Playwright verwendet. Ablauf: echte App-Shell → Solo-Welt → Klavieraktion → vier Anbieter → Play / Sperre → Verkleinern → Darts → Mobilansicht → Anbieterwechsel → Systemmenü → Saloon verlassen. Medien-/Anbieterantworten sind **keine Fixtures**. Messungen verwenden native Medienzeit bzw. offizielle Anbieter-Widget-APIs; diese SDKs werden zur Diagnose im Test geladen, die Produktsteuerung bleibt nativ.

`node scripts/e2e-music-providers.mjs` legt Screenshots und den strukturierten Ergebnisbericht unter `data/runtime/valentine/test-artifacts/music-providers/` ab. Desktop 1440×1000, Mobil 430×900. `scripts/e2e-venue-interactions.mjs` bleibt der separate direkte-Audio-/Bank-/Poker-Regressionstest (Bankantworten darin ausdrücklich Fixtures).

Frisch geprüft: 180 Clienttests in 49 Dateien sowie `npx pnpm -r build` bestanden. Der Anbieter-E2E unterscheidet erfolgreiche Wiedergabe von erwarteten externen Sperren; ein bestandener UI-/Lifecycle-Test bedeutet ausdrücklich nicht, dass das gesperrte YouTube-Video oder die aktuell gesperrte Suno-Quelle Ton abspielt. Die Testzahl umfasst auch bereits bestehende parallele Projektarbeit; es wurden nicht 180 neue Medientests geschrieben. Read-only Review fand die Darts-Stackingregression; diese wurde behoben.

**Noch offen:** gemeinsame Session-Queue, Host-/Moderationsrechte, Synchronisierung, Discord-Activity-CSP/URL-Mappings und deren reale Wiedergabeabnahme. Zwei zuverlässig gestartete Browserquellen und eine zeitweise erfolgreiche Suno-Probe sind kein Discord-/Multiplayernachweis. Die Einbettsperre der konkreten YouTube-Video-ID wird nicht umgangen. Keine weitere Benutzer-Zuarbeit oder OpenIV-Datei für die vorhandenen Links erforderlich; kein erneuter MP3-Auftrag. Für die unverändert gesperrte YouTube-ID bleibt die Anbieterwebsite oder ein anderes einbettbares Video der Weg.

## Offizielle Referenzen

- [YouTube IFrame API einschließlich Fehler101/150 und Beispiel für vorhandenen IFrame](https://developers.google.com/youtube/iframe_api_reference)
- [YouTube-Richtlinien: sichtbare Player und keine Trennung von Audio/Video](https://developers.google.com/youtube/terms/developer-policies)
- [Mixcloud Widget JavaScript API](https://www.mixcloud.com/developers/widget/)
- [SoundCloud Widget API](https://developers.soundcloud.com/docs/api/html5-widget)
- [Suno: offizielle Songfreigabe](https://help.suno.com/en/articles/2565761); konkreter first-party Player `https://suno.com/embed/d3dea5eb-2c97-4676-9d90-766edb369aae` im Browser geprüft. Keine öffentlich dokumentierte allgemeine Suno-Steuer-API behauptet.

Linear: [H4R-70](https://linear.app/h4real82/issue/H4R-70), weiterhin In Progress wegen gesonderter Plattform-/Providerabnahmen.

## Abschlussbelege 19.10.2026

- Anbieter-E2E, Start 07:18:55 MESZ: bestanden; Mixcloud und SoundCloud mit fortschreitender Wiedergabe, YouTube150 und Suno-Medienfehler4 als externe Einschränkungen ausdrücklich erfasst. Bericht: `data/runtime/valentine/test-artifacts/music-providers/report.json`.
- App-Shell-Venue-Regression, Start 07:20:24 MESZ: bestanden, keine Browserfehler; direktes Testaudio, Bar, Poker und Bank-HTTP-Fixtures. Bericht: `data/runtime/valentine/test-artifacts/venue-interactions-app/report.json`.
- Gebaute Vorschau auf Port4180, Start 07:23:20 MESZ: bestanden, keine Browserfehler; kein DEV-API, keine Darts-Aktion auf der Straße, natives Kontextmenü auf Welt und Systemmenü unterdrückt, Fortsetzen und mobile Menüansicht geprüft. Bericht: `data/runtime/valentine/test-artifacts/porch-menu-production/report.json`.

Die drei Browserberichte wurden nach den letzten Produktänderungen frisch erzeugt. H4R-70 bleibt für gemeinsame Sessions und Discord-Abnahme In Progress.
