# Valentine Social Hub: Meilenstein-Fahrplan

**Umgesetzt am18.10.2026:** H4R-84 (lokale Straßenrücksetzung) und H4R-85 (Header/animierte Atmosphäre/Blur) sind frisch abgenommen. [Ergebnis, Prüfungen und Grenzen](Recovery-Menu-Validation-2026-10-18.md). Steuerung, Coins, Netzwerk und Interiors bleiben die nachfolgenden Aufgaben.

**Verbindlicher Feedback-Nachtrag18.10.2026:** [Auswertung H4R-83](Feedback-Auswertung-2026-10-18.md). Benutzerpriorität jetzt **Poker → Bar mit Musik → Kino**, Testgruppe Benutzer plus1–2 Freunde. Zuerst Festhängen/Recovery H4R-84 und Kollisionsursachen, dann Menüpolitur H4R-85 und Steuerung H4R-86. Coins/Persistenz H4R-87–89, Erweiterungskatalog H4R-90. H4R-33/60 sind bereits Done; neue Umsetzung noch nicht begonnen. Ältere Planungslisten H4R-55–82 unten bleiben der damalige Bestandsindex.

Stand: 17.10.2026. Leitauftrag [H4R-54](https://linear.app/h4real82/issue/H4R-54). Benutzer autorisiert mehrere Stunden selbstständige Arbeit ohne Bestätigungen. Diese Roadmap hält vorgeschlagene Produktentscheidungen und echte Implementierungsstände auseinander. Keine Termine oder Arbeitsstunden erfunden.

## Ziel und klare Arbeitsreihenfolge

Valentine wird ein begehbarer sozialer Hub: allein erkunden, privat gemeinsam treffen, an Aktivitäten teilnehmen und eine Erinnerung hinterlassen. Menü und Spiel sind ein durchgängiger Ablauf. Alle gewünschten Aktivitäten sind erfasst; die bestehende Karte, Authentifizierung und Netzphysik bleiben technische Voraussetzungen. Unfertige Stitch-Gestaltung ist Referenz und wird unverändert erhalten.

Neue Linear-Struktur: **fünf native Meilensteine und 28 konkrete Arbeitsaufträge H4R-55–82**, zusätzlich Planungsauftrag H4R-54. Bestehende M0–M3 und ihre Aufgaben bleiben erhalten; keine Duplikate für Persistenz, Wiederverbindung, Interiors oder Foundation-Abnahme. Nur tatsächlich begonnene Planung/Implementierung steht In Progress.

## Meilensteine und Abnahme

| Phase | Ergebnis | Eintritt / Parallelität | Fertig, wenn |
| --- | --- | --- | --- |
| M0 bestehend | belegte Valentine-Außenroute | aktuell; braucht weitere Terrainquellen | H4R-25–30 tatsächlich abgenommen; Bild/Build allein reichen nicht. |
| UX neu | Screens, Modi, Settings, Aktivitäten und DEV-Menüprobe | kann parallel zu fehlenden Map-Assets laufen | Spezifikationen widerspruchsfrei, bedienbarer gekennzeichneter DEV-Prototyp, echte Zustands-/Fehlerprüfung. Keine automatische Produktionsfreigabe unfertiger Optik. |
| M1 bestehend + S1 neu | Solo und private gemeinsame Welt | UX, Source-Physik, Identität und Foundation | ein Session-/Renderer-Lebenszyklus, private Lobby, wirkliche Zwei-Client-/Discord-Prüfung und Wiederverbindung. |
| S2 neu | Bahnhof und soziale Orte | S1; für Innenzugänge H4R-47 | Concierge, Mechanik-Infostand, Gespräch, eigene Getränkekarte, klar begrenzte Medienfähigkeiten. |
| S3 neu | vollständige Tischspiele | Aktivitätskern, Rollen, Reconnect/private Sichten | Poker zuerst; Mäxchen und Skat danach separat mit Regel-/Leak-/Abbruchtests. Persistente Coin-Einsätze erst nach H4R-87/88. |
| S4 neu | Kino, Rennen, Erinnerungsraum | jeweilige Provider-/Route-/Interior-/Persistenz-Gates | echte Medienfähigkeit je Plattform, servergeführtes Rennen, persistente moderierte Erinnerungen; H4R-82-Gesamtmatrix. |
| M2/M3 bestehend | Quest/Kampf/Jagd, Erweiterungen/Optimierung | bleiben eigener Backlog | nicht still als Social-Hub-MVP-Voraussetzung ausweiten; nach eigener Abnahme bearbeiten. |

Kein neuer offener Public-Server als erster Release. Private Einladungen und begrenzte Teilnehmerräume verringern den anfänglichen Moderations-/Betriebsumfang. Die reale Kapazität folgt Messung, keine 32/64/60FPS-Zusage aus Konzeptbildern.

## Konkrete Sprintfolge

1. **Jetzt, ohne Zuarbeit:** exakte Exportanforderung und Zielordner, frische Stitch-/Code-/Linear-Bestandsaufnahme, Architektur/UX/Settings/Activities und Abhängigkeiten. DEV-Menü/echter Solo-Lifecycle und echte Einstellungsprobe separat bauen und prüfen. Keine Quellen erfinden.
2. **Außenwelt/Fundament:** nach Eingang konkreter Originalexporte Terrain integrieren, ganze Source-Route und Serverkollision abnehmen. Parallel Session-Identität und private Lobby umsetzen; H4R-34 ist nachfolgende Abnahme und darf seine Implementierung nicht zyklisch blockieren.
3. **Sozialer erster Spielschnitt:** Station, Saloon/Chat, Aktivitätsteilnahme, Rollen, kuratierte Getränkekarte. Tischkern und als erste Aktivität Poker, gefolgt von Bar mit Musik und anschließend Kino; Musik nur für tatsächlich geprüfte Adapter.
4. **Weitere Kartenspiele:** Mäxchen mit sichtbarer Regelversion und fachlich belastbares Skat nach Poker. Black Jack/UNO/Schnautz als zusätzliche Designkarten H4R-90; keine parallele Fertigbehauptung.
5. **Spätere Ortsmodule:** Kino nach Providerprobe, Rennen nach echter Route/Pferdquelle, Erinnerungsraum nach begehbarem Interior/Eigentums-Persistenz. Diese drei können fachlich unabhängig geplant werden.
6. **Abnahme:** Rollen-/Leak-/Reconnect-/Leave-Matrix mit zwei Clients, Browser/Discord, Desktop/Mobil; gemessene Performance, Dokumentation und finaler Build.

## Konkrete To-dos für den nächsten Dev-Sprint

| Reihenfolge | Aufgabe | Abnahme / Voraussetzung |
| --- | --- | --- |
| 1, parallel | H4R-61: servergeprüfte Identität und getrennten Gastmodus implementieren | H4R-56 ist spezifiziert. Gefälschte/abgelaufene/fremde Tickets lokal ablehnen; ein echter Discord-Nachweis bleibt zusätzlich nötig. |
| 1 | H4R-84 und H4R-29/28: Festhängen diagnostizieren und sichere Straßenrücksetzung | Kein Noclip/geratenes Ziel; echter Boden, freie Kapsel, Grenze und Weiterlaufen nach Reset. H4R-33 ist bereits Done. |
| 2, parallel | H4R-85/86: konkretes Menüfeedback und Maus-/Kameravertrag | H4R-60 Done bleibt frühere Shell-Abnahme. Animation/Blur/Originalheader neu; Click/Drag/Interaktion eindeutig trennen, Settings H4R-63 nur wirksam erweitern. |
| 2, nach Lieferung | H4R-28: genau belegten Terrainexport inventarisieren, konvertieren und registrieren | Originaldatei und Ziel aus Benutzerliste. Unbekannte Quellen erst identifizieren; Hash/Bounds/Manifest und echten Boden prüfen. |
| 3 | H4R-29/30: metrische Serverkollision und verbleibende Route abnehmen | Echte Bodendeckung nötig. Verfügbare Teilstrecken dokumentieren, Gesamtkarte nicht aus Teilroute freigeben. |
| 4, danach | H4R-62 und H4R-34: private Lobby und Foundation mit zwei Clients abnehmen | Geprüfte Identität, App-Shell und Quellkollision; Join/Leave/Host-Wechsel/Disconnect tatsächlich testen. |

Der eine belegte Export der
[Zuarbeitsliste](../Valentine-Benoetigte-Zuarbeit-2026-10-17.md) ist inzwischen erledigt.
Aktuell ist keine weitere Datei von dir erforderlich.
Zusätzliche Archivansichten sind nur bei bisher nicht gezeigten Namen hilfreich;
dieselben acht sichtbaren Namen sind schon ausgewertet.
Regel-/Aktivitätsfeedback ist optional und blockiert die aktuelle Planung nicht.

## Sämtliche neuen Issues

| Issue | Arbeit | Meilenstein | Fachliche Blocker |
| --- | --- | --- | --- |
| [H4R-55](https://linear.app/h4real82/issue/H4R-55/bildschirmarchitektur-und-navigation-aus-aktuellem-stitch-entwurf) | Bildschirmarchitektur und Navigation aus aktuellem Stitch-Entwurf spezifizieren | ux | Planung ohne technische Fremd-Abnahme |
| [H4R-56](https://linear.app/h4real82/issue/H4R-56/solo-multiplayer-und-renderer-lebenszyklus-als-session-vertrag) | Solo, Multiplayer und Renderer-Lebenszyklus als Session-Vertrag festlegen | ux | Planung ohne technische Fremd-Abnahme |
| [H4R-57](https://linear.app/h4real82/issue/H4R-57/einstellungsoptionen-gegen-echte-laufzeitfahigkeiten-prufen-und) | Einstellungsoptionen gegen echte Laufzeitfähigkeiten prüfen und katalogisieren | ux | Planung ohne technische Fremd-Abnahme |
| [H4R-58](https://linear.app/h4real82/issue/H4R-58/valentine-aktivitaten-mit-regeln-orten-und-teilnahmeablauf) | Valentine-Aktivitäten mit Regeln, Orten und Teilnahmeablauf spezifizieren | ux | Planung ohne technische Fremd-Abnahme |
| [H4R-59](https://linear.app/h4real82/issue/H4R-59/dev-app-konzept-mit-menu-echten-solo-ubergangen-und-einstellungsprobe) | DEV-App-Konzept mit Menü, echten Solo-Übergängen und Einstellungsprobe bereitstellen | ux | H4R-55, H4R-56, H4R-57 |
| [H4R-60](https://linear.app/h4real82/issue/H4R-60/produktive-app-shell-mit-navigation-und-sicherem-spiele-lebenszyklus) | Produktive App-Shell mit Navigation und sicherem Spiele-Lebenszyklus integrieren | sessions | H4R-55, H4R-56, H4R-59, H4R-33 |
| [H4R-61](https://linear.app/h4real82/issue/H4R-61/serverauthentifizierte-discord-identitat-und-getrennten-gastmodus) | Serverauthentifizierte Discord-Identität und getrennten Gastmodus absichern | sessions | H4R-56 |
| [H4R-62](https://linear.app/h4real82/issue/H4R-62/private-sessions-mit-lobby-einladungen-und-tatsachlicher) | Private Sessions mit Lobby, Einladungen und tatsächlicher Kapazitätsanzeige umsetzen | sessions | H4R-56, H4R-60, H4R-61, H4R-29 |
| [H4R-63](https://linear.app/h4real82/issue/H4R-63/fahigkeitsbasierte-lokale-einstellungen-mit-wirksamen-adaptern) | Fähigkeitsbasierte lokale Einstellungen mit wirksamen Adaptern integrieren | sessions | H4R-57, H4R-60 |
| [H4R-64](https://linear.app/h4real82/issue/H4R-64/ortsgebundene-aktivitaten-mit-teilnahme-sitzen-und-ruckkehr-zur-welt) | Ortsgebundene Aktivitäten mit Teilnahme, Sitzen und Rückkehr zur Welt kapseln | social | H4R-58, H4R-62, H4R-37 |
| [H4R-65](https://linear.app/h4real82/issue/H4R-65/sessionrollen-textchat-und-moderation-fur-gemeinsame-inhalte-abgrenzen) | Sessionrollen, Textchat und Moderation für gemeinsame Inhalte abgrenzen | social | H4R-61, H4R-62 |
| [H4R-66](https://linear.app/h4real82/issue/H4R-66/stations-schaffner-mit-sessionubersicht-und-nachvollziehbaren) | Stations-Schaffner mit Sessionübersicht und nachvollziehbaren Aktivitätsempfehlungen umsetzen | social | H4R-64, H4R-65, H4R-37 |
| [H4R-67](https://linear.app/h4real82/issue/H4R-67/stations-infostand-mit-kontextbezogenem-mechanik-handbuch-und) | Stations-Infostand mit kontextbezogenem Mechanik-Handbuch und Übungsablauf umsetzen | social | H4R-64, H4R-57, H4R-37 |
| [H4R-68](https://linear.app/h4real82/issue/H4R-68/saloon-treffpunkte-mit-lokaler-anwesenheit-und-gesprachseinstieg) | Saloon-Treffpunkte mit lokaler Anwesenheit und Gesprächseinstieg umsetzen | social | H4R-64, H4R-65, H4R-47 |
| [H4R-69](https://linear.app/h4real82/issue/H4R-69/eigene-saloon-getrankekarten-mit-rollen-und-kosmetischer-bestellung) | Eigene Saloon-Getränkekarten mit Rollen und kosmetischer Bestellung bereitstellen | social | H4R-68, H4R-65, H4R-35 |
| [H4R-70](https://linear.app/h4real82/issue/H4R-70/https-musikstreams-fur-browser-und-discord-mit-klarer) | HTTPS-Musikstreams für Browser und Discord mit klarer Anbieterfähigkeit erproben | social | H4R-57, H4R-65 |
| [H4R-71](https://linear.app/h4real82/issue/H4R-71/saloon-musik-mit-host-warteschlange-und-lokalen-lautstarken) | Saloon-Musik mit Host-Warteschlange und lokalen Lautstärken synchronisieren | social | H4R-70, H4R-68, H4R-65 |
| [H4R-72](https://linear.app/h4real82/issue/H4R-72/autoritativen-tischkern-fur-karten-und-wurfel-mit-privaten) | Autoritativen Tischkern für Karten und Würfel mit privaten Spielersichten bauen | tables | H4R-64, H4R-65, H4R-36 |
| [H4R-73](https://linear.app/h4real82/issue/H4R-73/maxchen-als-erstes-vollstandiges-wurfelspiel-mit-festem-regelsatz) | Mäxchen mit festem Regelsatz und sichtbarer Anleitung implementieren | tables | H4R-72 |
| [H4R-74](https://linear.app/h4real82/issue/H4R-74/poker-als-getrennte-servergefuhrte-texas-holdem-variante) | Poker als getrennte servergeführte Texas-Hold'em-Variante implementieren | tables | H4R-72, H4R-88 (produktive Coins) |
| [H4R-75](https://linear.app/h4real82/issue/H4R-75/skat-mit-festem-drei-spieler-regelsatz-und-gultigen) | Skat mit festem Drei-Spieler-Regelsatz und gültigen Stichentscheidungen umsetzen | tables | H4R-72, H4R-74 |
| [H4R-76](https://linear.app/h4real82/issue/H4R-76/kino-anbieter-und-sichtbaren-video-embed-fur-browser-und-discord) | Kino-Anbieter und sichtbaren Video-Embed für Browser und Discord getrennt nachweisen | world | H4R-57, H4R-65 |
| [H4R-77](https://linear.app/h4real82/issue/H4R-77/kinozelt-mit-sitzteilnahme-und-synchroner-host-zeitleiste-integrieren) | Kinozelt mit Sitzteilnahme und synchroner Host-Zeitleiste integrieren | world | H4R-76, H4R-64, H4R-47 |
| [H4R-78](https://linear.app/h4real82/issue/H4R-78/pferderennen-auf-belegter-valentine-route-und-zuganglichem-stallzugang) | Pferderennen auf belegter Valentine-Route und zugänglichem Stallzugang entwerfen | world | H4R-58, H4R-27, H4R-28, H4R-30 |
| [H4R-79](https://linear.app/h4real82/issue/H4R-79/pferderennen-mit-autoritativen-checkpoints-zielzeit-und-ergebnis) | Pferderennen mit autoritativen Checkpoints, Zielzeit und Ergebnis umsetzen | world | H4R-78, H4R-62, H4R-29 |
| [H4R-80](https://linear.app/h4real82/issue/H4R-80/einfachen-erinnerungsraum-mit-kuratierten-gegenstanden-und-eigentum) | Einfachen Erinnerungsraum mit kuratierten Gegenständen und Eigentum planen | world | H4R-58, H4R-47, H4R-35 |
| [H4R-81](https://linear.app/h4real82/issue/H4R-81/persistente-erinnerungsgegenstande-mit-eigentumsprufung-und-moderation) | Persistente Erinnerungsgegenstände mit Eigentumsprüfung und Moderation integrieren | world | H4R-80, H4R-61, H4R-65, H4R-35, H4R-47 |
| [H4R-82](https://linear.app/h4real82/issue/H4R-82/valentine-social-hub-mit-zwei-clients-und-browser-discord) | Valentine-Social-Hub mit zwei Clients und Browser-/Discord-Fähigkeitsmatrix abnehmen | world | H4R-66, H4R-67, H4R-69, H4R-71, H4R-73, H4R-77, H4R-79, H4R-81, H4R-34, H4R-46, H4R-74, H4R-75 |

## Bestehende Issues bewusst wiederverwenden

| Issue | Verwendung in diesem Fahrplan |
| --- | --- |
| H4R-27/28/29/30 | Quellwelt, Terrain, metrische Serverkollision und vollständige Route; echte Gates für S1 und Rennen. |
| H4R-33 | Projektweite Input-/Menü-Guards; DEV-Probe muss ihre eigenen Guards belegen, ohne die vollständige Bestandsprüfung vorzutäuschen. |
| H4R-34 | Foundation-Abnahme nach Identität/Lobby/Source-Kollision; kein Blocker ihrer eigenen Implementierung. |
| H4R-35 | Server-Persistenz und Autosave; Erinnerungen/Getränkekarten verweisen darauf, keine zweite DB-Initiative. |
| H4R-36 | 30-s-Reconnect, passend für Aktivitäts-Snapshot-/Sitzreservierung ergänzen. |
| H4R-37 | belegte POIs/Mechanikbestand revalidieren; neue Aktivitäten verwenden diese Anker. |
| H4R-44 | Posse-/Gruppenmodell; eine Sessionrolle ist nicht automatisch Mitglied einer Posse. |
| H4R-46 | Discord Review Readiness einschließlich tatsächlicher Medien-/Invite-Fähigkeiten. |
| H4R-47 | begehbare Interior-/Tür-/Bodenquellen, später jedes Haus; keine sofortige Vollmöblierung. |
| H4R-49 | Größen/Drawcalls/Ladezeiten messen; neue FPS-/Kapazitätsangaben basieren darauf. |
| H4R-50/51 | Dokument-/Architekturkonsistenz und vorhandene Asset-/DB-Grenzen. |

## Was gerade blockiert ist – und was nicht

Nach Batch08 fehlen für die vollständige Map noch 39 weitere schneidende HD-Terrain-Bounds-Kandidaten. 30 l_09-Originalnamen sind aus vollständigen OpenIV-Ansichten bekannt, neun Namen anderer Sektoren bleiben `[FLAG: Data Missing]`. Die zuletzt angeforderten drei Exporte sind integriert; aktuell kein weiterer Pflicht- oder Massenexportauftrag. Codex kann Registrierung, bestehende Quellen, Tools und Planung weiter bearbeiten, aber keine nicht vorhandenen Geländedreiecke oder Haus-/Pferdmodelle rekonstruieren. Eine exakte Benutzerliste steht in `D:/Projects/RDO-RPG/docs/Valentine-Benoetigte-Zuarbeit-2026-10-17.md`.

Planung, navigierbare DEV-Menüs, Settings-Validierung, Input-/Lifecycle-Tests, Regeldaten und Verträge brauchen diese zusätzlichen Assets nicht. Live-Authentifizierung/Provider-/Discord-Portal-/DB-Änderungen bleiben eigener ausführbarer Auftrag mit tatsächlicher Umgebung und Nachweis; die autonome Planung verlangt keine Secrets vom abwesenden Benutzer.

## Dokumente und Stand

Die vier Spezifikationen H4R-55–58 sind erstellt und unabhängig gegengelesen.
Die getrennte DEV-Probe H4R-59 hat 83 Client-Tests, Pflicht-Build und zehn reale
Sessionzyklen einschließlich Fehler/Abbruch/POI-Fokus bestanden.
[Prüfbericht](App-Concept-Validation-2026-10-17.md).
H4R-60 hat eine konkrete produktive lokale Shell-Umsetzung mit Prüfbericht [Frontier-Shell](Frontier-Shell-Validation-2026-10-17.md); deren Status folgt ausschließlich der frischen vollständigen Issue-Abnahme. H4R-61–82 bleiben eigenständige Aufgaben, keine implizit implementierten Aktivitäten.

- `App-Screens-2026-10-17.md`: aktueller Stitch-Abgleich, komplette Ansichten und UX-Zustände.
- `App-Architecture-2026-10-17.md`: Modi, Session-/Renderer-Grenzen, Input, Identität und Persistenz.
- `App-Settings-2026-10-17.md`: Option, Default, Scope, echte Fähigkeit/Adapter.
- `Valentine-Activities-2026-10-17.md`: Ortsmodule, Regeln, private Sichten und Abnahmen.
- `Media-Feasibility-2026-10-17.md`: aktuelle Primärquellen und getrennte Browser-/Discord-Provider-Gates.
- `docs/superpowers/plans/2026-10-17-app-concept.md`: enger ausführbarer DEV-Plan.

Planungs-Done bedeutet diese spezifizierten Artefakte und nachprüfbare Linear-Abbildung. Es bedeutet nicht, dass Poker/Kino/Rennen/Multiplayer bereits gebaut sind. Umsetzungs-Issues bleiben Backlog oder bei tatsächlich begonnener Teilumsetzung In Progress. Keine Änderungen an Main-Runtime, kein Commit/Push, kein Upload oder Live-Migration aus dieser Roadmap ableiten.


## Folgeaufträge aus ausgefülltem Feedback18.10.2026

Auswertung H4R-83; neue Implementierungen noch nicht begonnen. Aktuelle Status/Blocker aus Linear.

| Issue | Konkreter Folgeumfang |
| --- | --- |
| [H4R-84](https://linear.app/h4real82/issue/H4R-84/festhangende-spieler-uber-einen-gepruften-strassenpunkt-sicher) | FesthÃ¤ngende Spieler Ã¼ber einen geprÃ¼ften StraÃŸenpunkt sicher zurÃ¼cksetzen |
| [H4R-85](https://linear.app/h4real82/issue/H4R-85/stitch-menu-mit-animierter-atmosphare-glasflachen-und-exaktem-header) | Stitch-MenÃ¼ mit animierter AtmosphÃ¤re, GlasflÃ¤chen und exaktem Header verfeinern |
| [H4R-86](https://linear.app/h4real82/issue/H4R-86/klickbewegung-kontextaktionen-und-kameradrehung-mit-eindeutigen) | Klickbewegung, Kontextaktionen und Kameradrehung mit eindeutigen Mausgesten planen und integrieren |
| [H4R-87](https://linear.app/h4real82/issue/H4R-87/accountgebundenes-coins-konto-mit-einmaligem-startbonus-und-anti) | Accountgebundenes Coins-Konto mit einmaligem Startbonus und Anti-Farming entwerfen und implementieren |
| [H4R-88](https://linear.app/h4real82/issue/H4R-88/coin-spenden-und-spieleinsatze-mit-atomaren-transfers-und-settlement) | Coin-Spenden und SpieleinsÃ¤tze mit atomaren Transfers und Settlement absichern |
| [H4R-89](https://linear.app/h4real82/issue/H4R-89/trophaen-und-preisitems-mit-eigentum-bankverkauf-und-sicherem-tausch) | TrophÃ¤en und Preisitems mit Eigentum, Bankverkauf und sicherem Tausch ergÃ¤nzen |
| [H4R-90](https://linear.app/h4real82/issue/H4R-90/zusatzliche-valentine-spiele-als-abgegrenzten-erweiterungskatalog) | ZusÃ¤tzliche Valentine-Spiele als abgegrenzten Erweiterungskatalog spezifizieren |
