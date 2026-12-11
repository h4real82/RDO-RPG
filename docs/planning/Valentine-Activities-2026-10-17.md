**Präzisierung18.10.2026:** Gebäude-/Minigame-Register sind als editierbare Einzelordner angelegt; Originalräume sollen erkennbar adaptiert, ursprünglich geschlossene Häuser zunächst mit leerem Holzboden geöffnet werden. Eigene ausdrücklich markierte Aktionsanker sind zulässig. Aktuelle Vorgabe: [Gebäude-/Minigame-Register](Gebaeude-Minigame-Register-2026-10-18.md). Ältere pauschale Verbote eigener Layout-/Aktionspunkte unten sind dadurch ersetzt.

# Valentine: soziale Orte und Minigames

**Benutzerentscheidungen18.10.2026:** [vollständige Feedback-Auswertung](Feedback-Auswertung-2026-10-18.md). Reihenfolge **Poker → Bar/Musik → Video**,2–3 Personen insgesamt.5000 einmalig je dauerhaftem Account,100 pro neuer Valentine-Session (Benutzerantwort bestätigt; Reconnect/Reload nicht erneut); eigene übertragbare Spiel-Coins/Preisitems gewünscht. H4R-87/88/89 führen Konto/Settlement/Items. Ältere mengen-/regelbezogene Arbeitsvorschläge unten sind keine gegenteilige Nutzerentscheidung. Zusätzliche neun Spiele H4R-90.

Stand 17.10.2026 · H4R-58 / H4R-64–82. Alle Regeln, Mengen und Prioritäten unten sind Arbeitsvorschläge aus dem Benutzerziel. Echte Weltanker und fehlende Originaldaten werden nicht durch Designannahmen ersetzt.

## Gemeinsamer Spielablauf

Ankommen → am Bahnhof Orientierung erhalten → durch die belegte Welt zum Ort gehen → Regeln/Plätze ansehen → mitspielen oder zuschauen → Runde/Medien gemeinsam erleben → in dieselbe Welt zurückkehren. Kein Zwangsauftrag und keine Kampfpflicht. Ziele sind verständlicher Einstieg, Anwesenheit anderer und nachvollziehbare kurze Aktivitäten.

Vorgeschlagene Zielzeiten für Tests, keine gemessenen Produktwerte: Einstieg in Solo unter einer Minute nach geladenen Assets, einer bestehenden Aktivität in höchstens drei bewussten Schritten beitreten, erste Würfelrunde in ungefähr fünf Minuten verstehen. Lange Kartenrunden benötigen klare Ausstiegs-/Vertretungsregeln.

## Orts- und Modusmatrix

| Aktivität | Quelle / Ort | Solo | Private Session | Quellen-/Abnahmegrenze |
| --- | --- | --- | --- | --- |
| Saloon-Treffpunkt | `val_03_saloon_ext` (Smithfield) und `val_saloon2` (Keane) | Ort erkunden, Regeln/Beispielkarte | Anwesende, Gespräch, Musik, Getränke | Außenhüllen belegt; echte Sitz-/Bar-/Türanker und Interiors separat prüfen. |
| Karten-/Würfeltisch | Vorschlag: ein Saloon oder gesondertes belegtes Haus | Regeln; Übung erst mit echtem lokalem Regeladapter | Sitzplätze, Zuschauer, Tischrunden | Konkreter Originaltisch/Transform `[FLAG: Data Missing]`; keine erfundenen Tische platzieren. |
| Pferderennen | Vorschlag: eine nachgewiesene Stallung als Anmeldung | Später Zeitfahren | Privates Rennen | `val_03_stable_ext` / Auktionsställe nur Kandidaten für Zugang. Pferd, Animationsset und gesamte Route `[FLAG: Data Missing]` bis geprüft. |
| Kino | `val_07_magiclantern_ext` | Zulässiges Video selbst ansehen | Sitzgruppe + Host-Zeitleiste | Außenquelle belegt; Sitze, Leinwand-/Eintrittsanker und Medienprovider noch nicht abgenommen. |
| Schaffner/Concierge | `val_01_trainstn_ext` | Ortsübersicht, Solo-Möglichkeiten | aktuelle Session + Empfehlungen | Stations-Exterior belegt; NPC-/Standtransform `[FLAG: Data Missing]`. Funktion zunächst über belegten POI, nicht geratenen NPC. |
| Mechanik-Infostand | zweiter Stationsdienst | Steuern/Interagieren lernen | dieselbe Anleitung ohne Session zu verändern | Exakter zweiter Standanker `[FLAG: Data Missing]`. |
| Erinnerungsraum | ein später geprüftes begehbares Haus | eigene lokale Erinnerung | dauerhafte Community-Erinnerungen | Haus/Interior-/Slot-Auswahl noch offen; H4R-47 bleibt Gate. |

Vorschlag: zuerst wenige sauber belegte Zugangspunkte statt alle Häuser gleichzeitig möblieren. Der Benutzerwunsch „später jedes Haus betreten“ bleibt erhalten; der erste Erinnerungsraum darf ein einzelner funktionierender Raum sein. Großer Wald bleibt dekorativ und außerhalb des Spielfelds; dort wird keine Rennroute erfunden.

## Aktivitätskern

Jede Definition enthält stabile ID, Art, Regelversion, erlaubte Modi, fachliche Kapazität, nötige Fähigkeiten und Referenz auf einen geprüften POI/Quellanker. Kein Modul trägt eigene handgesetzte Koordinaten. Teilnahme wird vom Server anhand Session, Position, Rolle, Platz und Zustand bestätigt. Ein Spieler kann in derselben Session nur einen aktiven Sitz/Rennplatz besitzen.

Gemeinsame Zustände: `unavailable → available → joining → waiting → active → result → leaving`; alternativ `spectating`, `reconnecting`, `error`. Nicht verfügbar hat einen Grund (Quelle, Provider, Rolle, Mitspieler), keine tote Schaltfläche. Ein Sitzzähler ist servergeführt. Gleichzeitiges Beitreten zum letzten Platz muss genau einen Gewinner ergeben.

Öffentliche Ereignisse zeigen Teilnahme, Zug, Uhr, öffentliche Ergebnisse. Private Sicht zeigt nur eigene Karten/Würfel. Spätere Reveal-Ereignisse enthalten ausschließlich nach Regel offengelegte Daten. Keine vollständigen privaten States in Clientlogs, Debugschemas oder Zuschauer-Snapshots. Server-Zufall mit geeignetem kryptografischem Generator; Seed/Replay-Daten bleiben während der Runde privat. Nicht als manipulationssicher gegen einen bösartigen Host-Server bewerben.

Aktionen sind versioniert und idempotent. Serverzeit steuert Fristen, nicht `Date.now()` des Browsers. Disconnect reserviert kurz nach H4R-36; danach definierter Skip/Fold/Forfeit/Abbruch je Spiel. Zuschauer dürfen sich nicht mitten im Zug zu einem informationsbevorzugten aktiven Sitz machen.

## Saloons, Gespräch und eigene Getränkekarte

Erster Schnitt: Anwesenheit, klarer Raumname, öffentlicher Session-/Ortschat, lokales Stummschalten/Blockieren und Link zum bestehenden Discord-Sprachkontext. Keine Mikrofonautomatik, kein unbemerkter Kanalwechsel. Eigene räumliche Sprachübertragung wäre ein eigener Technik-/Moderationsauftrag und wird nicht als bereits existierende Discord-Funktion behauptet.

Host/Moderator pflegt eine begrenzte Karte: Getränk-ID, Name, kurze Beschreibung, kuratiertes Icon, Reihenfolge, aktiv/inaktiv. Vorschlag maximal 20 Einträge mit kurzen Texten. Bestellen erzeugt zunächst eine kosmetische Bestätigung/Emote; keine neue Wirtschafts- oder Buffmechanik und kein Echtgeld. Spielwährung ist im neuen Feedback ausdrücklich gewünscht; kosmetische Erstbestellung bleibt möglich. Coinpreise/Inventarverbrauch erst nach autoritativem Konto-/Itemadapter H4R-87–89. Ein kosmetisches Getränk darf nicht über das Legacy-Inventar duplizierbare Gegenstände erzeugen.

Musik ist ein freiwilliges gemeinsames Angebot mit klarer Quelle und lokalem Stop/Mute. Host-Warteschlange und Regeln gehören zur Session, Lautstärke gehört dem einzelnen Hörer. Providerwechsel unterbricht keine Eingabe oder Tischrunde. Siehe Media-Feasibility.

## Kartenspiele und Würfel

### Späteres Würfelmodul: Mäxchen / „Valentine Mäxchen v1“

Bewusste Hausregel als Vorschlag, weil Familienvarianten unterschiedlich sind: zwei normale Würfel, 2–6 Spieler, zunächst drei Rundenleben, keine Einsätze. Rangfolge von niedrig nach hoch: normale Zahlen aus höherem und niedrigerem Würfel, dann Pasche 11 bis 66, dann 21 als Mäxchen. 12 ist dieselbe Würfelkombination wie 21. Ansage muss gegenüber der vorigen gültigen Ansage steigen; gleiche Ansage ist in v1 nicht erlaubt.

Wer dran ist, sieht ausschließlich den eigenen geheimen Wurf und kann ihn wahr oder höher als geworfen ansagen. Nächster Spieler entscheidet glauben und neu würfeln oder anzweifeln. Beim Anzweifeln wird nur der angezweifelte Wurf offengelegt: eine erfüllte/übertroffene Ansage kostet den Zweifler ein Leben, eine zu hohe Ansage den Ansagenden. Mäxchen verdoppelt den Verlust in dieser vorgeschlagenen Variante; Maximum/Übergang eindeutig testen. Verlierer beginnt die nächste Minirunde, Startansage wird zurückgesetzt. „Durchschieben“, Blindansage und abweichende Sonderwürfe bleiben außerhalb v1.

Das UI zeigt vor Ready ausdrücklich die Hausregelversion und Rangfolge. Testfälle umfassen alle 36 Würfelpaare, Normalzahl/Pasch/21-Grenzen, Gleichansage, Reveal, ausgeschiedene Sitze, Timer und Request-Replay. Solo heißt zunächst Regeln und Würfelübung, nicht heimlich ein vollständig gebauter Bluff-Bot.

### Poker

Poker ist jetzt die erste Nutzerpriorität für2–3 Personen. Texas Hold’em mit2–6 Plätzen bleibt der konkrete Varianten-Vorschlag, noch keine ausdrücklich genannte Hausregel. Produktive Einsätze nutzen persistente Spiel-Coins mit H4R-87/88. Eine vorgezogene Übung darf getrennte rundenlokale Testchips nutzen, erfüllt aber nicht die produktive Coin-Abnahme. Alle Spieler sehen Blinds, potbezogene öffentliche Einsätze und Board; nur sie selbst sehen ihre Hand bis zur regelgerechten Offenlegung. Dealer/Blinds, Preflop/Flop/Turn/River, All-in, Side-Pots, Split-Pots und Heads-up-Sonderfälle benötigen echte Regeln und Tests. Keine manuell vom Client gesetzten Gewinner.

Vor Implementierung einen konkreten Regelstand und eigene Online-/Timeout-Ergänzungen festschreiben. [Poker TDA](https://www.pokertda.com/poker-tda-rules/) ist fachliche Referenz für Turnierabläufe, ersetzt aber kein vollständiges digitales Spielmodell. Keine Behauptung, die aktuellste Version sei bereits implementiert. Ein reduziertes Lernspiel müsste sichtbar anders heißen; nicht als vollständiges Poker ausgeben.

### Skat

Vorgeschlagener Umfang: drei aktive Spieler, 32 Karten, Reizen, Skat aufnehmen/drücken bzw. Handspiel, Farb-/Grand-/Nullspiel mit korrekter Bedienpflicht und Auswertung. Fachliche Referenz: [Internationale Skatordnung des DSkV](https://skatgericht.dskv.de/internationale-skatordnung/). Vor Implementierung genaues Dokument/Version archivieren und Spielwert-/Überreizungsfälle fachlich prüfen. Varianten wie Ramsch sind zusätzliche Hausregeln, keine stillen Lückenfüller.

Skat folgt nach dem gemeinsamen Tischkern und einem kleineren vollständigen Spiel. Ein fehlender dritter Spieler blockiert eine reguläre Runde mit Erklärung. Bots sind ein eigener Auftrag; ein zufälliger legaler Zug ist kein belastbarer Skat-Gegner.

## Pferderennen

Solo-Zeitfahren und gemeinsames Rennen teilen ein später geprüftes Routenobjekt mit geordneten Checkpoints, Start-/Zielvolumen, zulässiger begehbarer Strecke und Regelversion. Ein Stallzugang öffnet die Anmeldung; das Rennen startet erst nach Ready/Countdown. Pferdemodell, passende Animationen, Boden-/Wandkontakt und Startaufstellung müssen belegt sein; ein beschleunigter Spielerpunkt ist kein fertiges Pferd.

Server besitzt Uhr und Checkpointfortschritt. Bloße Entfernung zum Ziel genügt nicht: Sprünge, falsche Reihenfolge, Teleport, Rückwärtsquerung, Abkürzung außerhalb des zulässigen Korridors und Bewegung vor Start werden geprüft. Zielzeit stammt vom Server; Gleichstand/DNF/Disconnect sind definierte Ergebnisse. Keine Rennroute über noch fehlendes Terrain oder in den dekorativen Wald setzen. Erst Source-Route abnehmen, dann Visualisierung/Belohnung.

## Kino und gemeinsame Medien

Teilnahme reserviert Sitz/Ansicht, zeigt Provider und ermöglicht lokale Wiedergabezustimmung. Host führt Queue/Zeitleiste, Publikum lokale Lautstärke. Die Welt kann weiterlaufen, eine fokussierte Kinoansicht darf Weltinput sperren. Ein sichtbarer Providerplayer kann der erste technische Schnitt sein; eine echte Leinwandtextur erfordert einen dafür erlaubten direkten Videostream, nicht den Zugriff auf YouTube-Iframe-Pixel.

Provider- und Plattformgrenzen, Werbung, Autoplay und Reconnect siehe `Media-Feasibility-2026-10-17.md`. Nicht jeder beliebige YouTube-/Live-Link wird unterstützt. Unterschiedlich lange Werbung wird nicht durch wiederholtes Zwangs-Seeking „synchronisiert“.

## Bahnhof: zwei getrennte Dienste

Concierge liest erlaubte Mitglieder/Anwesenheit und verfügbare Aktivitäten der aktuellen Session. Empfehlungen verwenden deterministische Regeln: passender Modus, erforderliche Mitspieler, freie Plätze, zugänglicher Ort und bestätigte Fähigkeit. Beispiel: „Am Würfeltisch ist noch ein Platz frei“ nur bei tatsächlich frei reservierbarem Platz. Jede Empfehlung nennt ihren Grund; ein KI-Dienst ist dafür nicht erforderlich.

Mechanik-Infostand erklärt aktuelle Tasten, Kontextwechsel, Regeln, Medienzustimmung, Wiederverbindung und Verlassen. Kurze Übungen laufen lokal oder als ausdrücklich gekennzeichnete Übung, ohne eine echte Sessionrunde umzuschreiben. Die Anleitung liest die echte Actionmap. Beide Dienste sind als Panels möglich, bis originale NPC-/Standpositionen belegt sind.

## Erinnerungsraum und „Ich war hier“

Vorschlag: privater benannter Community-Raum mit kuratierten Objektvorlagen und festen belegten Slots. Bestätigter Nutzerwunsch: Post-it oder gewonnenes Item, für dieselben Freunde auch in späterer Sitzung sichtbar. Erster Schnitt kann eine Textnotiz sein; ein werttragendes Gewinnitem verweist später auf genau eine Eigentumsinstanz nach H4R-89, ohne zweite handelbare Kopie. Urheber/Zeit, spätere Sichtbarkeit und Entfernen mitprüfen. Keine frei hochgeladenen 3D-Modelle, keine beliebigen externen Bild-URLs und keine physische Itemwirtschaft als Voraussetzung.

Persistenter Datensatz: `worldId, interiorId, slotId, templateAssetId, authorId, text, createdAt, updatedAt, revision, moderationState`. Transform nur aus geprüften Slots oder einem später validierten Placement-Volumen. Vorschlagslimits: fünf Objekte je Autor, 50 je Raum, Widmung bis 160 Zeichen; Werte konfigurierbar und später anhand Benutzung prüfen.

Eigentümer darf eigenes Objekt entfernen; Moderator kann Inhalte ausblenden. Konkurrierendes Belegen eines Slots atomar entscheiden. Eine neue Session derselben Community zeigt dieselben Gegenstände, andere private Welten nicht. Slot-Reset ist kein Inventar-Refund, solange kein Inventarobjekt konsumiert wird. H4R-35 und H4R-47 sind Voraussetzungen; keine Live-Datenbankänderung in diesem Plan.

## Mess- und Abnahmematrix

Je Aktivität zwei Clients plus Zuschauer testen: Beitreten, letzter Platz gleichzeitig, legitime Aktion, illegale fremde Aktion, Disconnect/Recover, Host-Wechsel, Verlassen, Raumwechsel, Ergebnis. Private Daten und Texte aus fremden Welten dürfen nicht auftauchen. Bei Medien lokal mute/off ohne Auswirkungen auf andere; beim Verlassen kein weiterlaufender Ton. Bei Rennen reale Route/Fristen; bei Erinnerungen Neustart und Eigentum. Messungen/Belege an H4R-82, keine Abnahme aus Konzeptbildern.
