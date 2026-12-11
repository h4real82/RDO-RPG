# Medienanbieter: konkrete Benutzerquellen und Fähigkeitsentscheidung

Stand 17.10.2026 · H4R-70/71/76/77. Ergebnis einer Dokumentationsprüfung, **kein Wiedergabenachweis** in Browser oder Discord. Originale unverändert im Benutzer-Intake `docs/TEMP/User-Intake/Media-Testquellen/Quellen.md`.

## Originalwünsche

- Kino: https://www.youtube.com/watch?v=gmA6MrX81z4
- Musik: https://www.youtube.com/watch?v=k_bRQkca7hA&list=RDk_bRQkca7hA&start_radio=1
- Zusätzlich Spotify verbinden und den Go-Live-Stream eines Spielers aus demselben Discord-Kanal im Kino sehen.

## Entscheidung pro Fähigkeit

| Fähigkeit | Belegter Stand | Umsetzung / nächster Nachweis |
| --- | --- | --- |
| YouTube-Einzelvideo im Kino | IFrame-Player ist eine dokumentierte Wiedergabeform. Ob das konkrete Video eingebettet werden darf und hier tatsächlich startet, ist noch offen. | Sichtbarer DOM-Player auf einer Kinooberfläche, lokale Startaktion, Providerkontrollen, Stop/Destroy bei Verlassen. Kein YouTube-Bild als WebGL-VideoTexture versprechen. Browser und Activity separat testen. |
| YouTube-Musik | Der Videoplayer darf nicht zu einem unsichtbaren Audioplayer oder Audioextrakt werden. | Als ausdrücklich sichtbare YouTube-Sitzung prüfen. Für Musik beim freien Herumlaufen weiterhin erlaubte direkte HTTPS-Audioquellen oder externes persönliches Hören planen. |
| YouTube-Radiomix `RD…` | Die übergebene URL enthält einen Mix und `start_radio=1`; die offiziellen Embed-Parameter beschreiben Playlists, aber keinen gemeinsamen deterministischen Radiomix-Vertrag. | Original erhalten. Den Mix nicht als serverweit identische Queue behandeln. Separat testen; als ausdrücklich benannte Alternative das Einzelvideo `k_bRQkca7hA` anbieten, ohne die Originalquelle still umzudeuten. |
| Spotify im Spiel / gemeinsamer Saloon-Sender | Die aktuelle Developer Policy nennt Spiele sowie das gleichzeitige Bespielen mehrerer Hörer aus einer Quelle als unzulässige Anwendungen. | Keine Spotify-SDK-/OAuth-Integration für diesen Spielanwendungsfall einplanen oder freischalten. Persönliches Hören außerhalb des Spiels ist kein synchronisierter Saloon-Provider. SDK-Premiumanforderung allein würde die Use-Case-Grenze nicht beseitigen. |
| Discord-Go-Live im Kino | In der aktuellen öffentlichen Embedded-App-SDK-Kommandoliste ist keine Funktion zum Beziehen fremder Go-Live-Medienstreams enthalten. Die Activity-Netzwerkdokumentation unterstützt zudem kein WebRTC. | Aus den geprüften Quellen folgt **kein unterstützter direkter Importpfad**. Keine Stream-URL, Videospur oder Leseberechtigung erfinden. Native Discord-Streamansicht außerhalb der Spiel-Leinwand bleibt eine getrennte Benutzeraktion. Eigene Bildschirmfreigabe wäre ein anderer Auftrag und keine Anbindung des vorhandenen Discord-Streams. |

YouTube-Belege: [IFrame API](https://developers.google.com/youtube/iframe_api_reference), [Embed-Parameter](https://developers.google.com/youtube/player_parameters), [Developer Policies](https://developers.google.com/youtube/terms/developer-policies). Insbesondere: sichtbare Wiedergabe erhalten, kein Audioextrakt oder Hintergrundplayer. Die Grenzen des RD-Mixes sind hier eine konservative Projektentscheidung aufgrund des fehlenden dokumentierten Synchronisationsvertrags, keine Behauptung, dass jede RD-URL technisch immer scheitert.

Spotify-Belege: [Developer Policy, Abschnitt III](https://developer.spotify.com/policy), [Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk). Keine Credentials oder Portaländerung für eine bereits auf Use-Case-Ebene ausgeschlossene Integration anfordern.

Discord-Belege: [öffentliche SDK-Kommandoliste](https://github.com/discord/embedded-app-sdk/blob/main/src/commands/index.ts), [Activity Networking](https://docs.discord.com/developers/activities/development-guides/networking), [User Actions](https://docs.discord.com/developers/activities/development-guides/user-actions). Der Befund ist auf diese öffentlichen Schnittstellen begrenzt. `openShareMomentDialog` teilt ein Medienobjekt und ist kein Live-Stream-Abgriff. Für externe URLs sieht Discord `openExternalLink` mit Benutzerentscheidung vor.

## Gezielte nächste Probe

1. H4R-76: das konkrete Kinovideo im sichtbaren Player testen; Clientidentität/Referer, Mindestgröße, Autoplayblock und Fehler 100/101/150/153 erfassen. Ein erfolgreich geladenes IFrame ist noch kein Beleg laufender Wiedergabe.
2. H4R-70: das konkrete Musikvideo und den Originalmix getrennt prüfen. Kein Audio-only-Fallback aus YouTube. Bisher liegt keine direkte HTTPS-Audioquelle des Benutzers vor; diese Lücke bleibt offen.
3. Activity: reale Sandbox mit URL-Mappings/Frame-/Referrer-Verhalten prüfen; keine Browserprobe als Discord-Abnahme ausgeben. Bestehende Server-/Rollenblocker bleiben bestehen.
4. H4R-71/77 erst mit freigegebenem Provider aktivieren: Host teilt Quelle/Revision/Zeitbasis; jedes Mitglied entscheidet lokal über Wiedergabe und Lautstärke. Werbung, Liveinhalte und Mixe garantieren keinen identischen Verlauf.

Kein Medien-Download, Audioextrakt, Token, Drittanbieterlogin, Portalrecht oder neuer Backend-URL-Proxy wurde eingerichtet.
