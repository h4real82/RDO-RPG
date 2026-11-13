# Auswertung: App-, Gameplay- und Aktivitätenfeedback

**Umgesetzt am18.10.2026:** H4R-84 (lokale Straßenrücksetzung) und H4R-85 (Header/animierte Atmosphäre/Blur) sind frisch abgenommen. [Ergebnis, Prüfungen und Grenzen](Recovery-Menu-Validation-2026-10-18.md). Steuerung, Coins, Netzwerk und Interiors bleiben die nachfolgenden Aufgaben.

Stand 18.10.2026 · [H4R-83](https://linear.app/h4real82/issue/H4R-83). Original: [Feedback.md](<D:/Projects/RDO-RPG/docs/TEMP/User-Intake/App-Planung/Feedback.md>), Menüprobe17.10.26 um22:25, Windows11-Gaming-PC/Chrome155. Das Original bleibt unverändert. Diese Auswertung konkretisiert Anforderungen und die Reihenfolge; sie behauptet keine Umsetzung der neuen Funktionen.

## Was jetzt feststeht

- Gestaltung bleibt ausdrücklich [MENU SCREENS](https://stitch.withgoogle.com/projects/13198547175565752607?node-id=3685448016174192a49f29d4d05186f2), mit stärkerer Bildtreue, animierter Hintergrundatmosphäre und halbtransparenten geblurten Flächen.
- Header: **The Valentine Chronicles — RDO RPG — Troublemakers OUTLAW Web-Based Experience**. Die drei Textteile können responsiv aufgeteilt werden; Wortlaut erhalten.
- Navigation ist verständlich. Bestehende Zurück-/Escape-/Solo-/Settingsaktionen bleiben erhalten.
- Erste gemeinsame Aktivitäten: **Poker → an der Bar trinken und Musik hören → Video schauen**. Benutzer plus 1–2 Freunde bedeutet **2–3 Personen insgesamt**; Heads-up-Poker gehört damit zum ersten echten Mehrspielertest.
- Aktuelle Bewegungsfriktion hat Vorrang: Festhängen, sichere Straßenrücksetzung und nachvollziehbare Blockierursache. Gebäudenähe/Etagenansicht und Maus-/Kamerasteuerung folgen.
- Dauerhafter Account, Inventar und Coinskonto:5000 beim ersten aktivierten Profil,100 je qualifiziertem Beitritt zu einer neuen Valentine-Session; Spenden, Einsätze, Preise, Bankverkauf und Itemtausch.
- Erinnerung: Post-it oder gewonnenes Item; dieselben Freunde sollen es auch in einer späteren Sitzung wiederfinden.
- Zusätzliche Ideen vollständig erfasst: Black Jack, UNO, Schnautz/Schwimmen, Pferde-Arena, Bogen, Darts, Cornhole, Shooter und Cross-/Minigolf.

## Anforderungsmatrix

| Benutzerbeobachtung / Wunsch | Konsequenz und Abnahme | Linear | Reihenfolge |
| --- | --- | --- | --- |
| Wiederholt festgehangen, keine Befreiung | Sichere Aktion „Zur Straße zurücksetzen“ plus Reproduktion/Blockierdiagnose. Kein Noclip oder geratenes Ziel. | [H4R-84](https://linear.app/h4real82/issue/H4R-84/festhangende-spieler-uber-einen-gepruften-strassenpunkt-sicher), H4R-29/28/30 | Sprint1, zuerst |
| Vermutlich Höhenproblem, kein Springen | Hypothese prüfen; Boden, Stufen, Wand und Rand getrennt. Ein Sprungfeature ist weder bestätigt nötig noch ein Ersatz für fehlendes Terrain. | H4R-29/28 | Sprint1 |
| Stärkere Stitch-Nähe, animierter Hintergrund, Blur | Dekoanimationen und transparente Glasflächen, reduced-motion/Fallback; echte Aktionen und lesbare Zustände erhalten. | [H4R-85](https://linear.app/h4real82/issue/H4R-85/stitch-menu-mit-animierter-atmosphare-glasflachen-und-exaktem-header) | Sprint1 parallel |
| Exakter Headertext | Drei vorgegebene Textteile übernehmen, keine erfundenen Build-/Pingwerte. | [H4R-85](https://linear.app/h4real82/issue/H4R-85/stitch-menu-mit-animierter-atmosphare-glasflachen-und-exaktem-header) | Sprint1 |
| Gebäude nahe Spieler zu undurchsichtig | Verdeckende Dach-/Wandgruppen auf0.15/depthWrite=false, Restore; Etagenansicht nur mit belastbaren Gruppen-/Höhendaten. | H4R-32 | Sprint1/2 |
| Leere Häuser brauchen Holzfußboden | Autorisierter einfacher Ausbau, aber nur innerhalb belegtem Innenraum-Footprint/Geschoss; separat als selbst erstellter Ausbau kennzeichnen. | H4R-47 | Interiorphase |
| Linksklick laufen/Objektaktion | Echte Boden-/Objekthits, erreichbarer kollisionsgeprüfter Weg und eindeutige Aktionspriorität. Keine Bewegung durch Wände. | [H4R-86](https://linear.app/h4real82/issue/H4R-86/klickbewegung-kontextaktionen-und-kameradrehung-mit-eindeutigen) | Sprint2 |
| Rechtsklick Kontext, halten zum Drehen | Kurzer Rechtsklick Kontext; Rechtsziehen Kamerayaw; Drag-/Clicktrennung und verlorenen Pointer behandeln. | [H4R-86](https://linear.app/h4real82/issue/H4R-86/klickbewegung-kontextaktionen-und-kameradrehung-mit-eindeutigen) | Sprint2 |
| Alternativ Q/E drehen | E ist aktuell Interaktion. Rebinding/Konfliktprüfung, keine Doppelbelegung; Mauskamerageste zuerst als Arbeitsvorschlag. | [H4R-86](https://linear.app/h4real82/issue/H4R-86/klickbewegung-kontextaktionen-und-kameradrehung-mit-eindeutigen), H4R-63/67 | Sprint2 |
| Poker zuerst, kleine Gruppe | Tischkern+2-/3-Spieler-Abnahme, private Karten, Heads-up-Blinds, Pots/All-in/Reconnect. Mäxchen ist kein Pokerblocker mehr. | H4R-72/74 | Erste Aktivität |
| Bar/Getränke/Musik | Saloons, kuratierte Getränkekarte und bestätigter Medienadapter. Ursprüngliche URLs erhalten. | H4R-68–71 | Zweite Aktivität |
| Video schauen | Sichtbare funktionierende Wiedergabe, danach Host-Zeitleiste/Teilnahme; Browser/Activity getrennt. | H4R-76/77 | Dritte Aktivität |
| Konto/Profil,5000 Startbonus | Stabile servergeprüfte Identität, Profilaktivierung und einmalige atomare Bonusbuchung. | [H4R-87](https://linear.app/h4real82/issue/H4R-87/accountgebundenes-coins-konto-mit-einmaligem-startbonus-und-anti), H4R-61/35 | Vor persistentem Guthaben |
|100 je neue Valentine-Session, Anti-Farming | Benutzerantwort bestätigt: neue Valentine-Session, keine Minigame-Runde. Reconnect/Reload/Join-Leave-Schleifen dürfen keinen zweiten Anspruch erzeugen. | [H4R-87](https://linear.app/h4real82/issue/H4R-87/accountgebundenes-coins-konto-mit-einmaligem-startbonus-und-anti) | Vor Aktivierung dieses Bonus |
| Coins spenden und einsetzen | Atomare Transfers, Einsatzreservierung, einmalige Auszahlung/Refund; konkurrierende Requests. | [H4R-88](https://linear.app/h4real82/issue/H4R-88/coin-spenden-und-spieleinsatze-mit-atomaren-transfers-und-settlement) | Vor Coin-Poker |
| Pokale/Preise sammeln und verkaufen | Eindeutige Iteminstanzen, serverseitiger Katalogwert, Bankverkauf entfernt dasselbe Item atomar. | [H4R-89](https://linear.app/h4real82/issue/H4R-89/trophaen-und-preisitems-mit-eigentum-bankverkauf-und-sicherem-tausch), H4R-41 | Nach Kontokern |
| Mit Spielern Items tauschen | Beidseitig bestätigte Angebotsrevision, Reservierung, Abbruch/Disconnect, keine Mehrfachverwendung. | [H4R-89](https://linear.app/h4real82/issue/H4R-89/trophaen-und-preisitems-mit-eigentum-bankverkauf-und-sicherem-tausch) | Nach Eigentum/Inventar |
| Post-it oder Gewinn dauerhaft zeigen | Community-/Raumidentität statt flüchtiger Session-ID; Textnotiz separat, Item ausstellen ohne zweite handelbare Kopie. | H4R-80/81, [H4R-89](https://linear.app/h4real82/issue/H4R-89/trophaen-und-preisitems-mit-eigentum-bankverkauf-und-sicherem-tausch) | Erinnerungsraum |
| Weitere Regel-/Spielideen | Neun Designkarten und zugängliche Regelansicht; keine neun parallelen unfertigen Implementierungen. | [H4R-90](https://linear.app/h4real82/issue/H4R-90/zusatzliche-valentine-spiele-als-abgegrenzten-erweiterungskatalog), H4R-73/67 | Erweiterungsphase |

## Bewegungs- und Kameraplan

**Quellenbefund statt bestätigter Fehlerursache:** Im aktiven Restart kopiert PlayerController die geprüfte Kandidatenhöhe. SourceTraversal fragt TerrainGround an jedem Teilstück ab und unterscheidet `terrain`, `obstacle` und `boundary`. TerrainGround erlaubt derzeit bis 0.45 m Anstieg und 1.5 m Abstieg bei hinreichend aufwärts gerichteten Quellflächen. „Der Ball bleibt immer auf derselben Höhe“ trifft daher nicht als allgemeine Codebeschreibung zu. An einzelnen Stellen können fehlende Dreiecke, Stufen-/Wandkontakte oder Material-/Quellrollen trotzdem blockieren; der konkrete Benutzerfall ist noch nicht lokal reproduziert.

Recovery-Vorschlag: separater letzter geprüfter Straßenpunkt bzw. geprüfter Quell-Spawn. Vor Anwendung aktuellen Boden, freie Kapsel und Grenze prüfen; Input/Pfad löschen, Kamera nachführen. Ohne gültiges Ziel hilfreicher Fehler statt unkontrollierter Teleport. Im späteren Onlinebetrieb bestätigt der Server den Reset; während Rennen/Tischrunde gelten definierte Unterbrechungsregeln ohne Bonus oder Abkürzung. Ein Reset behebt keinen falsch klassifizierten Collider.

Etagenansicht ist größer als „Opacity ändern“: aktuelle Occlusion arbeitet entlang eines Kamera-Strahls an getroffenen Materialien. Gewünschte Nähe-/Geschosslogik braucht belegte Gebäude-/Raum-/Etagenzuordnung. Ganze Häuser allein aus einer Exterior-AABB in Stockwerke zu schneiden würde die Sicht und Kollision verfälschen. Fehlende Etagen-/Portalbelege bleiben `[FLAG: Data Missing]`. Eine autorisierte Holzfläche darf nach belegtem Footprint und Geschosshöhe als `authored-interior-floor` entstehen; keine erfundene historische Originalgeometrie behaupten.

## Wirtschaft: drei getrennte Verantwortungen

| Baustein | Arbeitsvorschlag | Wichtigste Tests |
| --- | --- | --- |
| Konto/Profil/Ledger | Servervalidierte Identität → dauerhaftes Profil → Konto. Bonus als eindeutig belegtes Ledgerereignis. Geldbeträge ganzzahlig. | Parallele Erstlogins, Mehrfachtab, Restart, wiederholter Request vergeben5000 nur einmal. |
| Transfer/Spielreservierung | Betrag vom Konto in reservierten Tischbetrag verschieben; autoritatives Ergebnis zahlt aus. Spende belastet/gewinnt zwei Konten atomar. | Keine Überziehung, keine verlorene Buchung, gleiche Summe vor/nach Transfer, Settle/Refund nach Crash genau einmal. |
| Gegenstände | Itemkatalog plus eindeutige Besitzinstanz; Inventar/ausgestellt/reserviert/verkauft als geregelte Zustände. Bankpreis vom Server. | Dasselbe Item nicht gleichzeitig verkaufen, tauschen und ausstellen; Angebot ändern hebt Bestätigung auf. |

**Bestätigt durch Benutzerantwort18.10.2026:5000 einmalig je Account und100 beim Beitritt zu einer neuen Valentine-Session; keine100 je Minigame-Runde.** Netzwerk-Reconnect/Reload und erneutes Betreten derselben Session zählen nicht erneut. Die qualifizierende Session braucht eine dauerhafte stabile Identität über Serverneustarts hinweg; ein flüchtiger Transport-Room-Identifier darf keinen zweiten Anspruch erzeugen. Zusätzlich sind Teilnahmebedingung und Rate-/Cooldown-Regeln nötig, weil eine neue künstliche Session-/Runden-ID allein Farmen nicht verhindert. Keine konkreten Minuten-/Tageslimits als bereits vereinbart ausgeben.

Eine feste Account-ID verhindert doppelte Ansprüche **desselben** Accounts, nicht automatisch mehrere kontrollierte Accounts. Accountwechsel-/Absprachenrisiken bleiben eigenes Balancing-/Moderationsthema.

Arbeitsannahme: Coins sind reine Spielwährung; kein Kauf, Auszahlungs- oder Echtgeldauftrag. Werte, Einsatzlimits, Bankverkaufsquoten und Tauschbarkeit einzelner Pokale sind vor Aktivierung zu konkretisieren. Texas Hold’em bleibt der vorhandene Varianten-Vorschlag; „Poker“ wurde im Feedback noch nicht genauer spezifiziert.

Persistenz schließt an H4R-35 an, Identität bleibt am autoritativen Server. Kein implizites Discord→Supabase-Auth-Mapping. Beziehungen zu Profilen/Konten/Iteminstanzen sind zunächst ein fachliches Modell, **keine neue Migration** und kein behaupteter Live-Schemabefund. Vor Umsetzung Live-Schema und History prüfen; Schreibrechte nach wirklichem Server-/Benutzerzugriff abgrenzen, Secrets bleiben serverseitig. Allgemeiner offizieller Referenzpunkt: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). Keine konkrete SQL-/SDK-Funktion aus diesem Plan ableiten.

## Erweiterungskatalog mit Originalreferenzen

Die Seiten sind als Inspiration/Regelreferenz erfasst, nicht als spielgetestete Vorlage oder vorhandene Einbettungsschnittstelle. Eigene zugängliche Varianten werden später getrennt entworfen. Keine fremden Assets/Spielclients wurden übernommen.

| Wunsch | Originalreferenz | Begrenzter nächster Designschritt |
| --- | --- | --- |
| Mäxchen/Maxle | https://www.spielewiki.org/wiki/M%C3%A4xchen | Regelsatz/Hausvarianten versionieren, im Handbuch und vor Ready zeigen. Direkter Abruf derzeit nicht gelungen; vorhandener Vorschlag bleibt Vorschlag. |
| Black Jack | https://www.spielewiki.org/wiki/Black_Jack | Dealerregeln, Kartenstapel, Split/Double und Einsätze konkret wählen. Direkter Abruf derzeit nicht gelungen. |
| UNO | https://www.spielanleitung.org/uno.html | Grund-/Hausregeln trennen; zusätzlich [Mattel-Regelblatt](https://service.mattel.com/instruction_sheets/UNO%20Basic%20IS.pdf) als Primärreferenz gelesen. Vor Umsetzung eine konkrete Edition wählen. |
| Schnautz/Schwimmen | https://kartenspiele.net/schnauz-schwimmen/ | Endzustand, Klopfen/Schieben und Wertungsvariante eindeutig machen. |
| Pferde-Arena | https://driftboss3.io/smash-karts | Kurze Pferde-Arena als eigene Idee gegenüber dem vorhandenen Checkpointrennen; Mechaniken/Teams/Objekte noch zu wählen. |
| Bogenschießen | https://www.crazygames.com/de/game/archery-world-tour | Ortsgebundene Zielrunde; eigene Ziel-/Wertungs-/Projektillogik, passende Stelle erst belegen. |
| Darts | https://www.crazygames.com/de/game/darts-club | Saloon-Tafel, konkreten Regelmodus, Zielgeste und autoritative Punkte festlegen. |
| Cornhole | https://www.crazygames.com/de/game/cornhole-league---board-games | Geprüfte Spielfläche, Würfe/Wertung und einfache Runde spezifizieren. |
| Shooter | https://www.crazygames.com/de/game/veck-io | Eigenständige Arena/Matchregeln und Abgleich mit H4R-42; kein Kampfzwang im sozialen Hub. |
| Cross-/Minigolf | https://www.spiele-kostenlos-online.de/sportspiele/golf-spiele/3d-mini-golf/ | Ball/Ziel/Schläge und kleiner Parcours, erst nach Boden-/Routenabnahme. Wald bleibt gesperrt. |

## Konkreter Sprint-Fahrplan

1. **Spielbarkeit:** H4R-84 zuerst; Ursache an reproduzierbaren Stellen untersuchen (H4R-29/28/30). H4R-32 für Nähe-/Verdeckungsfriktion weiterführen.
2. **Menüfeedback parallel:** H4R-85, exakter Header und Animation/Glasflächen; Bewegungs- und Sessionfunktionen regressionsprüfen.
3. **Steuerung:** H4R-86 mit Actionmap und erreichbaren Klickwegen, kein unkontrolliertes Click-Teleport.
4. **Mehrspieler-Fundament:** H4R-61/35/62/36 für Identität/Persistenz/Lobby/Reconnect. H4R-87 definiert das Konto; H4R-88 sichere Spiel-Coins.
5. **Erste Aktivität Poker:** H4R-64/65/72/74,2–3 echte Teilnehmer, private Hände und vollständige Runde. Eine vorgezogene Übung kann ausdrücklich getrennte Testchips haben; persistentes Coin-Poker braucht das Settlement.
6. **Bar/Musik, danach Kino:** H4R-68–71, anschließend H4R-76/77. Bisherige Medienbeispiele/Providergrenzen weiterverwenden. Dokuprüfung ist kein laufender Stream.
7. **Danach Preise/Erinnerung und weitere Spiele:** H4R-89, H4R-47/80/81 und H4R-90; klare einzelne Abnahmen.

Neue Umsetzungsaufträge bleiben Backlog, weil sie in dieser Auswertung nicht implementiert wurden. H4R-83 erfasst die abgeschlossene Auswertung; H4R-60 bleibt als frühere Shell-Abnahme Done. Ein neuer visueller Wunsch oder eine gemeldete Kollisionsfriktion erklärt diese alte Abnahme nicht rückwirkend zur vollständigen Map-Abnahme.

## Was noch von dir benötigt wird

**Keine Datei ist jetzt Pflicht; Feedback, Prioritäten, Gruppengröße und Links sind angekommen. Nicht erneut ausfüllen.**

- **100-Coins-Frage erledigt:** neue Valentine-Session. Keine erneute Antwort nötig. Konkrete Anti-Farming-Grenzwerte bleiben spätere Balancingwerte.
- Optional beim nächsten Festhängen einen Screenshot und den letzten Weg notieren: `D:\Projects\RDO-RPG\docs\TEMP\User-Intake\App-Planung\Festhaengen_01.png`, ergänzende Beschreibung in `Festhaengen.md` daneben. Keine neue vollständige Fotorunde.
- Originaler Stitch-Hintergrund nur falls verfügbar wie bereits beschrieben; es gibt weiterhin keinen neuen OpenIV-Exportauftrag.

Pflicht-Build und frischer Linear-Abgleich schließen diese Dokumentationsaufgabe ab. Es wurden keine Produktdateien, Rohassets, Live-Datenbank oder Portalrechte geändert.


Abschlussvalidierung: `npx pnpm -r build` in Main und Restart erfolgreich (Exit0), bekannte CJS-/Bundlegrößenwarnungen. Originalfeedback-SHA256 unverändert: `956e1098d1929d2b354140bca01fa52b459fc16e0fbac307bfd36ba738280f90`. Native Poker-/Wirtschaftsblocker frisch zurückgelesen; neue Spielbarkeit nicht behauptet. [Intake-Beleg](evidence/feedback-intake-2026-10-18.json).
