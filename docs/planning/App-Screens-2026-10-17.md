# Bildschirme, Navigation und Spieloberfläche

**Umgesetzt am18.10.2026:** H4R-84 (lokale Straßenrücksetzung) und H4R-85 (Header/animierte Atmosphäre/Blur) sind frisch abgenommen. [Ergebnis, Prüfungen und Grenzen](Recovery-Menu-Validation-2026-10-18.md). Steuerung, Coins, Netzwerk und Interiors bleiben die nachfolgenden Aufgaben.

**Neues konkretes Menüfeedback18.10.2026:** H4R-85 ergänzt Animation, halbtransparente Blurflächen und exakten Header „The Valentine Chronicles / RDO RPG / Troublemakers OUTLAW Web-Based Experience“. Systemmenü bekommt eine sichere Straßenrücksetzung H4R-84. H4R-86 plant Klickbewegung, Kontextmenü und eindeutige Kamera-/Interaktionsgesten. [Auswertung](Feedback-Auswertung-2026-10-18.md); H4R-84/85 sind jetzt umgesetzt, H4R-86 bleibt geplant.

**Aktualisierung nach konkreter Nutzerwahl:** Screen `3685448016174192a49f29d4d05186f2` frisch gelesen und als Layout umgesetzt. Zentrale Tokens `#141210`, `#A61C1C`, `#C69239`, `#E5DEC9`; HTML-Schriften Rye / Playfair Display / Crimson Text lokal mit OFL-Lizenzen. Die unten dokumentierten früheren Theme-Unterschiede sind historische Quellenkonflikte, keine noch offene Tokenentscheidung. Verfügbare Originalillustrationen aus demselben Projekt; alter Saloon-Bildlink HTTP403, daher dunkler Holz-Hintergrund als begrenzte Annäherung. [Prüfbericht](Frontier-Shell-Validation-2026-10-17.md).

Stand 17.10.2026 · H4R-55 · Referenz: [aktuelles Stitch-Projekt](https://stitch.withgoogle.com/projects/13198547175565752607). Frisch über Stitch-Connector und bestehenden Browser-Tab geprüft; 20 Screen-Datensätze, davon neun mit HTML einschließlich DESIGN.md. Einzelne Bilder und versteckte Varianten sind keine zusätzlich erforderlichen App-Seiten. Originalprojekt unverändert.

## Beobachteter Entwurf und Abgleich

| Stitch-Screen-ID | Sichtbarer Inhalt / Einordnung |
| --- | --- |
| `17793f8d75524de78d9f738e82b7699d` | Favorisierter Hauptmenü-/Session-Entwurf; Directory, drei Moduskarten, Einstieg/Spawn-Dialoge. |
| `3685448016174192a49f29d4d05186f2` | Vom Benutzer jetzt ausdrücklich ausgewähltes Hauptmenü: kompakter Header, Directory links, drei Moduskarten daneben. Diese eine Variante bestimmt die aktuelle Shell. |
| `106b964e414e4655ae71c91411b081f8` | 390×884 HTML-Variante trotz Desktop-Titel; mobile Struktur separat prüfen. |
| `281eba52999a439191b7a179a9de75da` | Codex-Viewport/Burger-Menü; aktuell visuelle Platzhalterfläche statt echter Three.js-Integration. |
| `c3cd88d5cc974002a495cd7e70c150e9` | Geöffnetes Systemmenü mit Inventar, Karte, Optionen, Anleitung und Verlassen. |
| `fa24d536a1664becae1049590ad492a0` | Multiplayer-/Posse-Variante mit Teilnehmer-/Menüelementen. |
| `cb83f38ecbd94e4295965194247cbb91` / `10b5022ad66944a1a467fb9b1d0eee2e` | Illustrierte Spielwelt mit zusätzlichem HUD. Waffen/Level/Wanted sind Konzeptinhalt, kein Beleg dieser Spielsysteme. |
| `16355573760786053067` | DESIGN.md/Designsystem als Referenz, keine zusätzliche Laufzeitseite. |

Evidenz: `docs/planning/evidence/stitch-inventory-2026-10-17.json` im Hauptcheckout. Fonts sind im aktuellen Designsystem Playfair Display und Vollkorn. Dunkles Holz, Pergament, Messing und rote Druckfarbe bleiben die Richtung. Theme-Metadaten und DESIGN.md widersprechen sich teilweise bei Primary/Background-Werten (`#ffb4ab`/`#A61C1C`, `#151311`/`#141210`): vor Produktion eine zentrale Tokenquelle festlegen, keine Screens einzeln nachfärben.

Nicht aus Mockdaten übernehmen: Build V0.9.4A, Lvl48, 6/32/48 Spieler, EU-Central, 60-Hz-Tick, 22-ms-Ping, CST-Ortszeit, Charakter-/Voice-Synchronisierung. Tatsächlicher bisheriger Server ist auf 20 Hz konfiguriert; Kapazität wird zur Laufzeit gemessen/konfiguriert. Fehlende Daten zeigen „nicht verbunden“/„nicht verfügbar“ statt erfundener Zahlen.

## Screen-Katalog

| ID / Bildschirm | Hauptaufgabe / Aktion | Zurück und Fehlerzustand | Erstes Ziel |
| --- | --- | --- | --- |
| A00 Boot/Capabilities | Sprache, Renderer/Storage/Plattform prüfen | WebGL fehlt → verständliche Hilfe/erneut prüfen | S1 |
| A01 Directory | Spielen, Einstellungen, Anleitung, Projektstand | Kein Server nötig; Gast-/Discordstatus echt | UX |
| A02 Moduswahl | Allein erkunden oder private Session | Directory; Multiplayer zeigt echte Verfügbarkeit | UX/S1 |
| A03 Lobby | Erstellen, Code/Einladung, Mitglieder, Regeln | Voll/privat/geschlossen/Verbindung weg; erneut versuchen | S1 |
| A04 Charakter/Profil | Namen/Avatar und tatsächlich vorhandene Auswahl | Nicht vorhandene Kleidung/Level nicht vortäuschen | Späterer einfacher Profil-Schnitt |
| A05 Einstieg/Laden | Auth, Assets, Spawn getrennt zeigen | Abbrechen, Retry, Fehlende Quelle erklären | S1 |
| G00 Welt/HUD | Bewegung, Ortsname, kontextuelle Interaktion | Kein ständig offenes Info-Dashboard | S1 |
| G01 Systemmenü | Fortsetzen, Karte, Aktivitäten, Einstellungen, Anleitung, Verlassen | Escape schließt, Fokus zurück | S1 |
| G02 Ortskarte | Orientierung, geprüfte POIs und Spielgrenze | Keine Teleport-Schaltfläche ohne Serverfunktion | S1/S2 |
| G03 Inventar | Tatsächlichen Bestand anzeigen | Leerzustand; spätere Wirtschaft nicht simulieren | Bestehendes H4R-41 |
| G04 Session/Teilnehmer | Wer ist da, Rolle, verfügbare Aktivitäten | Nur aktuelle Session, Block/Report | S1/S2 |
| G05 Verlassen bestätigen | Konsequenz einer laufenden Runde/ungesicherter Notiz erklären | Fortsetzen / sicher verlassen; kein unnötiger Dialog beim bloßen Panel-Schließen | S1 |
| S00 Einstellungen | Wirksame lokale Optionen, Capability-Hinweise | Zurück/Reset/fehlgeschlagener Speicher; siehe Settings-Matrix | S1 |
| S01 Anleitung | Aktuelle Steuerung und Mechaniken | Kapitel/Suche, fehlendes Kapitel-Fallback | S2 |
| S02 Projektstand/About | Echte Versions-/Quellen-/Featurestände | Kein Dashboard-Dauerpanel in der Welt | UX |
| E00 Reconnect/Fehler | Wiederverbindung, Frist, Rückkehr | Server weiter aktiv; keine Doppelteilnahme | S1 |
| P00 Activity-Join | Verfügbarkeit, Plätze, Regeln, Mitspielen/Zuschauen | Voll/gesperrt/nicht nahe genug | S2 |
| P01 Saloon | Anwesende, Gespräch, Getränkekarte, Musik | Jede Medienwiedergabe lokal opt-in | S2 |
| P02 Tisch | Sitzplätze, erlaubte Züge, privates Blatt, Timer | Zuschaueransicht, Frist, Aufgabe/Abbruch | S3 |
| P03 Kino | Sitzliste, Anbieter, sichtbarer Player, Host-Queue | Provider-/Autoplayfehler, Verlassen, lokal stumm | S4 |
| P04 Rennen | Anmeldung, Regel/Route, Countdown, Checkpoints, Ergebnis | DNF/Disconnect/Route gesperrt | S4 |
| P05 Erinnerung | Kuratiertes Objekt wählen, Slot, Widmung, Eigentum | Voll/moderiert/kein Recht; Entfernen ohne Itemduplikation | S4 |
| P06 Concierge | Mitglieder und begründete Empfehlungen | Niemand da/kein Platz/Quelle fehlt | S2 |
| P07 Mechanik-Infostand | Kurz erklären und gefahrlos üben | Zurück; keine echten Runden manipulieren | S2 |

Das sind Zustände/Ansichten, keine Aufforderung für jedes Panel eine neue Route oder einen neuen WebGL-Renderer anzulegen. Aktivitäten verlassen führt zur selben Weltposition bzw. einem geprüften freien Austrittspunkt.

## Primärer Benutzerfluss

Directory → Modus → Einstieg → echte Welt → E am geprüften Ort → Join/Regeln → Aktivität → zurück in dieselbe Welt. Alternativ Systemmenü → Aktivitätenliste zeigt nur verfügbare Orte, erläutert Wege und freie Plätze. Sie teleportiert nicht still und beginnt keine Runde ohne Teilnahme.

Solo kann Bahnhof/Ort erkunden, Regeln lernen, einen lokalen Übungsablauf verwenden und später Zeitfahren ausprobieren. Mehrspieler-only-Buttons erklären die fehlenden Mitspieler. Kein zufälliger „A.I. Outlaw“ gilt als implementierter Bot.

## Layout und Eingabe

Desktop-Menü darf die breite Ledger-Struktur aus Stitch verwenden. In der Welt nur ein kompakter Status-/Interaktionsbereich plus optional minimierte Karte. Mindestens etwa 75% der Spielfläche ohne persistente Panels; Spielfeldmitte und untere Mitte bleiben frei. Waffenrad, Bounty/Dead-Eye/Level nicht standardmäßig hinzufügen, solange die entsprechenden Systeme nicht existieren.

Ab 768 px zwei Menüspalten, darunter eine Spalte und Inhalte vertikal scrollbar; Hauptaktionen am unteren Panelrand erreichbar, nicht über dem Player. Touch-Ziele mindestens 44×44 CSS-px als Entwurfsziel. Für Tischspiele darf eine fokussierte Spielansicht den Canvas weitgehend ersetzen; sie ist bewusst ein Aktivitätsbildschirm.

Tab/Shift-Tab native Fokusnavigation, Enter/Space bestätigen, Escape oberste Ebene schließen. Sichtbarer Fokus, semantische Buttons, Modal-Fokusfang und Fokus-Rückkehr. Mobil gleichwertige sichtbare Aktionen für E/Escape/Join/Leave; Touch-Steuerung der Welt ist noch gesondert zu implementieren und nicht durch ein responsives Menü bewiesen.

Statusmeldungen als begrenzte `aria-live`-Ausgabe; laufende Koordinaten/FPS nicht ständig vorlesen. Textskalierung darf keine Aktionen abschneiden. Rot ist kein alleiniger Fehlerindikator; Text/Icon ergänzen. Animationen sparsam und über Bewegungsreduktion abschaltbar. Keine YouTube-Player mit Menürahmen oder HUD überdecken.

## Zustandskatalog für jede aktive Oberfläche

Mindestens verfügbar, fokussiert, gedrückt, lädt, leer, gesperrt mit Grund, Fehler mit Retry, getrennt/wiederverbindend und erfolgreich. Solo-Status, serverbestätigte Daten und lokale DEMO-Daten sichtbar unterscheiden. Kein „Online“-Grün aus einer vorhandenen WebSocket-URL ableiten.

## Abnahme

Alle Hauptpfade per Maus und Tastatur; 390×844 und 1440×900 ohne verdeckte Hauptaktion. Menü stoppt lokale Bewegung/Kamera; Escape im Input löscht nicht unerwartet den Entwurf; laufende Multiplayer-Zugfrist bleibt erkennbar. Nach zehn Start/Leave-Zyklen nur ein aktiver Canvas und keine mehrfachen Eingabeantworten. Unbekannte Kategorie, fehlendes DOM, Load-Fehler und gesperrter Storage bleiben bedienbar. Visuelles Konzept bleibt vorläufig bis Tokens, Zustände und Navigation zusammen geprüft sind.
