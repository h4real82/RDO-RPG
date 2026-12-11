**Update 19.10.2026:** Sichtbare lokale Anbieterplayer sind inzwischen implementiert und mit den Benutzerlinks geprüft. Mixcloud/SoundCloud spielen im Browser; Suno wechselhaft (früher abgespielt, später Medienquelle gesperrt); YouTube-Video4hVdpAk-K3E liefert Fehler150. Aktueller Nachweis: [Musik-Anbieter-Test](Musik-Anbieter-Test-2026-10-19.md). Direkte MP3-URL keine Voraussetzung mehr; Discord-/Sessionabnahme weiterhin separat. Nachfolgend der historische Entwurf vom17.10.

# Musikstreams und Kino: technische Machbarkeit

**Konkrete Benutzerquellen ergänzt:** [YouTube, Spotify und Discord-Go-Live: aktuelle Providerentscheidung](Media-Provider-Update-2026-10-17.md). Originale URLs erhalten. Keine Spotify-Spielintegration und kein bestätigter direkter Go-Live-Importpfad; YouTube-Wiedergabe in Browser und Activity noch separat nachzuweisen.

Stand 17.10.2026 · Quellen frisch geprüft. H4R-70/76 sind Machbarkeitsaufgaben; H4R-71/77 Implementierung. Noch kein Provider im Projekt nachgewiesen. Dieser Plan ändert keine Discord-Portal-Konfiguration und lädt keine Nutzermedien.

## Belegte Rahmenbedingungen

- Der YouTube-IFrame-Player bietet JavaScript-Steuerung für Video, Pause und Seek. Er ist ein Iframe, kein direkter MP4-Endpunkt für Three.js-Texturen. Mindestviewport 200×200 px; Controls müssen nutzbar bleiben. [IFrame API](https://developers.google.com/youtube/iframe_api_reference).
- YouTube fordert sichtbare, unverdeckte Player samt Controls; keine Spiel-HUD-Überlagerung davor. Automatischer Start hat Sichtbarkeitsbedingungen. [Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality).
- Browser können `play()` ablehnen; der Promise-/Fehlerzustand muss „Wiedergabe starten“ anbieten statt bereits laufenden Ton zu behaupten. [HTMLMediaElement.play](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play).
- Discord Activities nutzen Sandbox/Proxy und URL-Mappings; externe Bibliotheksrequests können an CSP scheitern. Ein normaler Browser-Erfolg belegt den Activity-Betrieb nicht. [Discord SDK URL Mappings](https://github.com/discord/embedded-app-sdk/blob/main/patch-url-mappings.md).
- Externe Links aus Activities werden über einen SDK-Befehl geöffnet; dabei kann Discord einen Nutzerdialog zeigen. [Discord User Actions](https://docs.discord.com/developers/activities/development-guides/user-actions).

Daraus folgt unsere technische Entscheidung, keine Herstellergarantie: zuerst zugelassene direkte Audioquellen und ein sichtbarer Kino-Player prüfen; Browser und Discord als getrennte Fähigkeiten. Ein externer Link ist ein Ausweichweg ohne gemeinsame In-App-Wiedergabe, kein gleichwertig fertiges Kino.

## Anbieteradapter und Fähigkeitsprüfung

| Quelle | Geplanter Adapter | Was tatsächlich geprüft werden muss | Offene Grenze |
| --- | --- | --- | --- |
| Eigene endliche HTTPS-Audiodatei | HTMLAudioElement | Format, CORS soweit nötig, Range/Seek, Autoplay, Stop/Dispose | Ohne Rechte/URL keinen erfolgreichen Produkttest behaupten. |
| Eigener Live-Musikstream | Audio-/ggf. Streamingadapter | Codec, Live-Latenz, HTTPS, Proxy/CSP, Ausfall | Gleicher Sender ist kein identischer zeitlicher Live-Puffer. |
| YouTube-VOD | Sichtbarer IFrame-Adapter | erlaubte Einbettung, Origin/Referrer, Player-Ready, Controls, Fehler, Plattform | Keine Pixel-/Audioextraktion oder erzwungene werbefreie Wiedergabe. |
| YouTube-Live | gesonderte Capability | DVR-Fähigkeit und zulässiger Seek, Nutzerlatenz | Kein pauschaler framegenauer Gleichlauf. |
| Eigene MP4/HLS-Videoquelle | HTMLVideoElement, später erlaubte VideoTexture | CORS, Codec, Browser/Discord, Wiedergabe und GL-Textur | Direkter Stream und Nutzungsrechte erforderlich; HLS nicht überall nativ. |

Host kann nur erlaubte Provider und normalisierte IDs/URLs einstellen. Keine beliebige HTML-/Iframe-Eingabe. Server lädt nicht ungeprüft beliebige URLs aus dem Internet oder privaten Netzwerk; kein allgemeiner „CORS-Proxy“ als Abkürzung. Ein begrenzter Anbieter-Katalog und veröffentlichte erlaubte Domains sind der Startumfang. Lokale Medienzustimmung vor externem Request, einschließlich externer Vorschaubilder. Ein Web-Erfolg bleibt Web-only bis zum separaten Discord-Nachweis.

## Musik im Saloon

Öffentlich repliziert: `providerId, mediaId, queueRevision, hostId, state`. Für endliche Dateien zusätzlich `basePositionSeconds, serverStartedAt, duration`. Lokale Lautstärke und individuelle Autoplayblockade werden nicht als Host-Pause repliziert.

Live-Radio teilt Quelle, Raum und Hostwechsel. Kein regelmäßiges Seek auf nicht seekbare Live-Puffer. Raum verlassen stoppt und entsorgt den Audioadapter; Menühintergrundmusik, Saloon und Kino haben ein definiertes Ducking-/Prioritätssystem. Eigener Master-Mute bleibt erreichbar. Ein fehlender Codec erzeugt lokalen Fehler und lässt Bewegung/Chat weiter funktionieren.

## Kino und Synchronisation

Zielvertrag für zulässige VODs: `revision, provider, mediaId, playing, basePositionSeconds, serverChangedAt`. Server verarbeitet Host-Aktionen und gibt Zeitbasis vor. Client berechnet Sollposition aus dieser Basis und einem gemessenen Serverzeitoffset, nicht aus zwei unkalibrierten Browseruhren. Nach Join/Resume korrigieren, erst nach Player-Ready und Zustimmung.

Als zu prüfende Toleranzen vorschlagen: unter 0.75 s keine Korrektur; darüber kontrollierte Resynchronisation mit Cooldown, kein hektisches Seek pro Frame. Werte sind Entwurfsziele und müssen an Provider-/Netzwerktests kalibriert werden. Falls PlaybackRate nicht zulässig/unterstützt ist, nicht vortäuschen. Während Werbung/Providerblockade eigenen Status anzeigen; keine forcierte Umgehung und keine Garantie vollständiger Synchronität. Live-Medien bekommen einen getrennten Vertrag.

Erster Schnitt: fokussierte Kinoansicht im DOM neben Sitz-/Sessiondaten. Originalplayer bleibt frei von HUD/Custom-Controls darüber. Eine dekorative leere Weltleinwand kann Ort zeigen, zählt aber nicht als laufende VideoTexture. Eine echte Videofläche in Three.js erst bei nachgewiesenem direkten zugelassenen Stream und CORS. Kein Download von YouTube-Videos durch den Server.

## Zustände, Rollen und Tests

`disabled → needs-consent → loading → ready → playing/paused → blocked/error → disposed`. Kontextunterschiede: `provider-unsupported`, `embedding-forbidden`, `autoplay-blocked`, `network-unavailable`, `media-ended`, `session-left`. Fehler betreffen zunächst den lokalen Player, nicht die ganze Session. Host/Moderator kann Queue ändern; Mitglieder dürfen lokal stumm/stoppen und problematischen Inhalt melden. Host-Wechsel wird versioniert, alte Queue-Aktionen werden verworfen.

Machbarkeitsnachweis je Plattform/Provider: sichtbarer Start durch Nutzer, reale Wiedergabe, Pause/Seek sofern verfügbar, Spätbeitritt, Hintergrundtab, Video gesperrt/gelöscht, fehlender Referrer, CORS/CSP-Ablehnung, Host-Wechsel, Unmute/Stop und Leave. Keine unbekannte kostenpflichtige API oder Portaländerung automatisch aktivieren. H4R-46 übernimmt später die Discord-Gesamtprüfung.

## Was wir erst später vom Benutzer benötigen

Für einen echten Provider-Test später eine eigene oder freigegebene HTTPS-Audioquelle und ein einbettbares Beispielvideo mit gewünschtem Anbieter. Zielablage für solche **Textangaben**: `D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Media-Testquellen/Quellen.md`; Zweck, Quelle, Anbieter und Nutzungsfreigabe notieren. Keine Passwörter, Streamkeys oder Cookies dort ablegen. Diese Angabe blockiert die aktuelle Planung/DEV-Menüprobe nicht.
