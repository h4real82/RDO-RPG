# App- und Session-Architektur

Stand 17.10.2026 · Planung H4R-56 · Umsetzung H4R-60–63. Auftrag: während der Abwesenheit selbstständig ausarbeiten. Die folgenden Entscheidungen sind begründete Arbeitsvorschläge, keine nachträglich behauptete Nutzerabnahme der Gestaltung.

## Produkt und Einstieg

Valentine ist zuerst ein sozialer, frei begehbarer Treffpunkt mit kurzen freiwilligen Aktivitäten. Hauptverben: erkunden, treffen, hinsetzen, zuschauen, spielen, gemeinsam Medien ansehen/hören und eine Erinnerung hinterlassen. Ein Besuch darf nach wenigen Minuten sinnvoll enden; eine Kampagne oder Kampfpflicht wird nicht aus dem Stitch-Bild abgeleitet.

Empfohlener erster spielbarer Schnitt: allein erkunden oder einer privaten Session beitreten; am Bahnhof Orientierung erhalten; im Saloon treffen; einen vollständigen Mäxchen-Tisch spielen. Kino, Rennen und dauerhafte Gegenstände folgen mit ihren eigenen Daten- und Fähigkeitsnachweisen. Poker und Skat sind eigenständige spätere Tischmodule. Bestehende Quest-/Kampf-/Jagd-Issues bleiben erhalten, sind aber nicht Voraussetzung dieses Social-Hub-Schnitts.

## Tatsächlich vorhandene Basis

- Plain TypeScript, Vite und Three.js; kein React-/Phaser-Wechsel nötig.
- `apps/client/src/main.ts` startet im normalen Build die DOM-App-Shell; expliziter Solo-Start erzeugt eine Runtime. DEV-Root bleibt Quellwerkzeug, `?view=inspector` Inspector und `?view=app-concept` dieselbe Shell. Produktive Debug-APIs sind entfernt. Die lokale Build-Vorschau ist kein Deployment.
- `bootstrap.ts` besitzt Renderer-Erzeugung/Dispose, `ValentineRuntime.ts` Welt, Input, Kamera und lokale Bewegung. `InteractionRuntime` zeigt vorläufige Fallback-Menüs.
- `verified-scene` enthält nach Batch08 150 Platzierungen/25 Terrain-Tiles. Registrierung/Spielgrenze vorhanden; 39 weitere HD-Terrain-Bounds-Kandidaten und größere begehbare Flächen fehlen. 648/1657 identische 10-m-Rasterproben bleiben ohne Mesh-Boden; daraus folgt keine Flächenquote.
- `world_room`: Legacy-Pixelraum. `valentine_source`: Meterraum mit ausschließlich Grenzautorität. Keine implizite Vollphysik oder automatische Netzwerkverbindung der lokalen Vorschau.
- `apps/client/src/discord.ts` und `/api/token` sind bestehende Integrationsansätze, kein frischer Produktions-Identitätsnachweis. Fehlende Secrets dürfen in Produktion nicht zu authentifizierten Mocks führen (H4R-61).
- H4R-35 führt Persistenz, H4R-36 Wiederverbindung, H4R-34 Zwei-Client-/Discord-Abnahme, H4R-33 Input-Guards. Diese Aufgaben nicht duplizieren.

## Zwei Spielmodi, zwei Plattformkontexte

| Achse | Auswahl | Bedeutung |
| --- | --- | --- |
| Spielmodus | Solo | Lokaler Simulationsadapter und eigene Save-ID; keine fremden Teilnehmer, keine implizite Serververbindung. Zunächst Erkundung/Übung, keine versprochene Storykampagne. |
| Spielmodus | Private Session | Autoritativer Server, Einladung/Zugang, feste Session-ID, gemeinsame Aktivitäten. Öffentliche Suche erst nach Moderation und belastbarer Kapazitätsmessung. |
| Plattform | Browser | Browser-Einstieg; Gast für Solo, Multiplayer-Identität separat prüfen. |
| Plattform | Discord Activity | SDK-Kontext und geprüfte Discord-Identität; derselbe fachliche Sessionvertrag, andere Invite-/Medienfähigkeiten. |
| Späteres Regelprofil | RP | Regeln/Moderationsprofil einer Multiplayer-Session, kein dritter Renderer und keine neue Authentifizierung nur durch eine Karte. |

Stitch zeigt drei attraktive Einstiegskarten. Empfohlene erste Navigation: zwei funktionsbezogene Karten und ein Discord-Kontextindikator; RP als spätere benannte Regelvorlage. Falls drei Karten gestalterisch bleiben, führt die RP-Karte in denselben Multiplayer-Vertrag und erklärt ihre tatsächliche Verfügbarkeit.

## Zustände und Eigentümer

```mermaid
stateDiagram-v2
  [*] --> boot
  boot --> menu
  menu --> modeSelection
  modeSelection --> lobby: Multiplayer
  modeSelection --> loading: Solo
  lobby --> joining
  joining --> loading: zulässiges Ticket
  joining --> sessionError: voll / gesperrt / offline
  loading --> playing: Manifest + Pflichtassets + Spawn bereit
  loading --> menu: abbrechen
  loading --> sessionError: Fehler
  playing --> systemMenu: Escape
  systemMenu --> playing: fortsetzen
  playing --> activity: serverbestätigte Teilnahme
  activity --> playing: verlassen / Abschluss
  playing --> reconnecting: Verbindung verloren
  reconnecting --> playing: Snapshot bestätigt
  reconnecting --> sessionError: Frist abgelaufen
  systemMenu --> leaving
  leaving --> menu: Ressourcen freigegeben
  sessionError --> menu: zurück
```

DOM-Router besitzt aktive Seite und Fokus; SessionController besitzt Modus, Load-Generation/Abbruchsignal und Session-Lebensdauer; Simulationsadapter besitzt fachlichen Zustand. Renderer besitzt ausschließlich Darstellung. DOM-Ansichten dürfen weder Räume erzeugen noch Koordinaten als Autorität überschreiben.

Zielstruktur (geplant, nicht als vollständig implementiert ausgeben):

```text
apps/client/src/app/
  AppShell.ts / AppShell.css          # DOM-Layout und Routing
  AppSessionController.ts            # ein aktiver Start, Abbruch/Dispose
  AppSettings.ts                     # validierte lokale Einstellungen
  InputContext.ts                    # world / menu / text / activity
  screens/                           # schlanke Ansichtsmodule
  session/LocalSession.ts             # Solo-Simulation
  session/NetworkSession.ts           # Transport und autoritative Snapshots
  activities/                        # Darstellung und private Spielersichten
packages/world-contracts/src/
  session.ts / activity.ts            # versionierte fachliche Verträge
apps/server/src/
  sessions/                          # Identität, Rollen, Raumzugang
  activities/                        # Regeln/Zufall/Timer/Aktionen
```

DEV-Konzept zunächst getrennt über `?view=app-concept`; keine ungeprüfte Stitch-Kopie als fertiges Produkt ausliefern.

## Lebenszyklus und Eingabe

Ein Start erzeugt genau einen Canvas/Renderer. Start ist nicht automatisch Bereit: Loading bleibt aktiv bis Pflichtassets und ein echter Boden am Spawn geprüft sind. Fehlende Randtiles werden als aktuelle Einschränkung erklärt, nicht mit einer Fake-100%-Ladeanzeige kaschiert. Netzbeitritt und Asset-Laden erhalten getrennte Fehlergründe.

Cancel/Leave erhöht eine Startgeneration und signalisiert Abbruch. Späte Promise-Ergebnisse werden entsorgt; sie dürfen keine neue Szene, globale Debug-API, HUD oder Listener einer neueren Session überschreiben. Dispose ist idempotent; Menü/Retry/Start zehnmal ist ein Pflichtfall. Pending Asset-Loads geben Leases nach Abbruch frei.

InputContext hat genau einen aktiven Besitzer. Textfeld/Karten-/Würfelpanel/Systemmenü blockieren Bewegung und Kamerazoom. Beim Öffnen gedrückte Bewegungstasten löschen; Schließen stellt Fokus an die auslösende Schaltfläche oder Spielfläche zurück. Escape schließt die oberste Ebene; Tab bleibt native Fokusnavigation in Menüs. Jeder Listener mit Null-Checks und try/catch; unbekannte Route zeigt ein schließbares Fallback.

Solo-Systemmenü pausiert die lokale Simulation, nicht nur eine Animation. Im Multiplayer läuft der Server weiter; das Menü stoppt lokale Bewegung, Zugfristen laufen sichtbar weiter. Ein verdeckter Tab wird nicht als Pause einer gemeinsamen Runde ausgegeben.

## Session-/Aktivitätsvertrag

Öffentliche Sessiondaten: ID, Map/Manifest-Version, Regelprofil, reale Kapazität, erlaubte Mitgliederansicht, Rollen, Serverzeit und Tickrate. Join-Ticket bindet geprüfte Identität, Session, Ablauf und Nonce. Discord-Userdaten aus dem Client sind Anzeigevorschläge, kein Eigentums- oder Rollenbeweis. Keine ungefragte Supabase-Auth-Verknüpfung.

Aktionshülle: `protocolVersion, sessionId, activityId, requestId, expectedRevision, actionType, payload`. Identität kommt aus der Verbindung. Server prüft Schema, Berechtigung, Nähe/Sitz, gültigen Zustand, Reihenfolge und Rate. Wiederholte Request-ID liefert dasselbe Ergebnis statt doppelter Bestellung/Platzierung. Öffentliche Zustände werden von privaten Karten/Würfeln getrennt übertragen; ein verborgenes DOM-Element schützt kein gemeinsames Schema.

Session-Host bestimmt Regeln, Teilnehmer bestimmen ihre lokale Lautstärke/Barrierearmut. Host-Wechsel ist ein servergeführtes Ereignis. Reconnect bindet dieselbe Identität und Mitgliedschaft, transportiert die passende private Sicht und hat eine Frist aus H4R-36. Nach Frist: Spielvariante legt Skip/Forfeit/Abbruch fest.

## Persistenz und Auslieferung

Solo, private Community-Welt und flüchtige Session sind getrennte Namespaces. Vorschlag: Solo-Speicher `(localProfile,saveId)`, gemeinsame Erinnerungen `(worldId,interiorId)` und flüchtige Runde `(sessionId,activityId,roundId)`. Ein zufällig neu erzeugter Room darf keine dauerhafte Eigentumsadresse sein.

Supabase speichert relationale Profile/Einstellungen/Positionen/Highscores und künftig separat beauftragte kuratierte Erinnerungsdatensätze. Keine GLBs oder Texturpakete in Postgres. Vor Migration H4R-35/Live-Schema/Migrationshistorie prüfen; dieser Plan führt keine Migration durch. Keine Service-Keys im Browser. Discord-Authentifizierung bleibt serverautorisiert.

## Abnahme und priorisierte Risiken

1. Quellphysik bleibt H4R-29-Gate; neuer Grenzraum ist keine fertige Multiplayer-Welt.
2. Privates Karten-/Würfelwissen niemals global replizieren.
3. Späte Loads, doppelte Listener und fortgesetzte Tastendrücke müssen durch echte Lifecycle-Tests belegt werden.
4. Medienfähigkeit Browser/Discord getrennt; Providerfehler dürfen Session/Bewegung nicht einfrieren.
5. Persistente Gegenstände brauchen Eigentum, Quoten, konkurrierende Änderungen und Moderation vor Öffnung für fremde Nutzer.

Definition S1 bestanden: Solo Start/Pause/Exit und private Zwei-Client-Session mit richtiger Quelle, Identität, Kollision, Disconnect/Recover und Speichertrennung tatsächlich geprüft. Ein Menübild oder grüner Build erfüllt das nicht.
