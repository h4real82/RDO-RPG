# RDO-RPG Project Directives (Antigravity & Gemini Agent Rules)

## Monorepo Governance & Architektonische Leitlinien (Permanent Rule Set)
1. **Single Source of Truth (Zero Duplication):** Jede Datei (Skript, GLB-Modell, Textur, Config) existiert genau einmal im gesamten Repository. Duplikate an verschiedenen Orten sind verboten.
2. **Lifecycle-Trennung (Raw vs. Production):**
   - **Vorbereitung / Rohdaten** (`data/raw/`, `data/reference/`) dienen ausschließlich der Entwicklung, Asset-Generierung und Planung.
   - **Implementierung** (`src/assets/`, `apps/`, `runtime/`) enthält nur die aktiv im Spiel/App verwendeten produktiven Assets. Ist ein 3D-Modell (z. B. Meshy-Charakter) nicht im Code implementiert, bleibt es strikt im Raw-Ordner oder wird ins Backup ausgelagert — es vermischt sich niemals mit dem aktiven Code-Pfad (**Asset-First-Prinzip: Kein Code ohne physisches Asset!**).
3. **Root-Hygiene:** Das Projekt-Root darf nur essenzielle Projekt-Configs und Einstiegspunkte enthalten. Keine losen `.yaml`-Dateien, keine API-Schlüssel wie `.tripo_key` oder verwaiste Secrets (gehören in `.env`), keine verwaisten `.md`-Dateien oder ungenutzten CMDs im Root.
4. **Tool-Beschränkung:** Es werden ausschließlich Artefakte und Konfigurationen von **Codex**, **Antigravity** und **VS Code-Cline-Deepseek** geduldet. Alle Reste anderer Tools (Cursor, Copilot, Hermes, etc.) sind restriktiv zu entfernen.
5. **Strict File Lifecycle:** Was nicht mehr Teil des Projekts oder der aktiven Planung ist, wird sofort aus dem Projektordner entfernt (entweder gelöscht oder sauber in ein externes Backup verschoben).

## ThreeJS Guard
- Dachüberhänge bei Gebäuden dürfen maximal 0.5 Einheiten über die Fassade ragen (historisch bündige Dachtraufen).
- Bei Verdeckung des Spielers zwischen Kamera und Charakter MUSS das blockierende Material (Dächer, Vordächer, Wände) stufenlos transparent werden (opacity: 0.15, depthWrite = false).

## Map Source of Truth und aktuelles Spielziel
- Benutzerentscheidung18.10.2026: Valentine wird eine wiedererkennbare, gut spielbare2,5D-Map, kein1:1-Nachbau. Diese aktuelle Entscheidung ersetzt ältere strengere Rekonstruktionsregeln für die Spielgeometrie, auch aus dem Skill rdo-map-reconstruction und alten Planungsdateien.
- Hauptstraßenverlauf, Ortsbereiche, wichtige Landmarken und bestätigte äußere Spielgrenze bleiben die gestalterische Grundlage. Der große Wald bleibt dekorativ und unzugänglich. Maßstab und Three-Basis X=gameX,Y=Höhe,Z=-gameY bleiben konsistent.
- Eingänge, Laufwege, Türöffnungen, Treppen und Innenraumgrundrisse dürfen bewusst vereinfacht/angepasst werden. Kollisionsrampen statt einzelner Stufen und einfache Wand-/Bodenflächen sind ausdrücklich erlaubt; exakte originale MLO-Footprints/Portale sind dafür keine Voraussetzung.
- Sichtgeometrie und Spielkollision dürfen getrennt sein. Kleinteilige Dekoration und Vorsprünge sollen nicht hängenbleiben lassen. Eigene Kollisionshüllen müssen sinnvolle Wände erhalten und tatsächliche Zugänge freilassen; keine pauschal durchlässigen Gebäude. Pro Bereich nur eine zuständige Spielkollision, keine zusätzlich blockierende alte Renderkollision.
- Innenräume müssen geometrisch plausibel aussehen und sicher begehbar sein. Einfache Einrichtung und leere Regale genügen; keine vollständige Originalmöblierung verlangen. Bodenflächen und Figur müssen bei Dach-/Wandtransparenz erkennbar bleiben.
- Eigene Spielgeometrie ausdrücklich als authored-gameplay kennzeichnen und zentral/reproduzierbar konfigurieren. Importierte Originale und deren Herkunft bewahren; gestalterische Näherungen nicht als verifizierte Originaldaten ausgeben. Die bisherigen strengen Quellenprüfungen gelten für Herkunftsbehauptungen und Originalimporte, nicht als Verbot eigener Gestaltung.
- L22 (weißer Bereich) ist ausdrücklich aus dem aktiven Scope genommen. Nicht weiter untersuchen oder als Abnahme-/Exportblocker führen.
- Maßgebliche visuelle Referenzen sind die gelieferten RDR2/RDO-Screenshots einschließlich P1–P8 und RenderGrenze.jpg. Media/-Bilder dienen ergänzend als Stilreferenz; die als fiktiv erkannte Valentine1926-Karte ist keine neue Grundrissvorgabe.
- Aktueller kurzer Fahrplan: docs/planning/Valentine-25D-Designentscheidung-2026-10-18.md. Spielbarkeit und erkennbare Gestaltung haben Vorrang vor kleinteiliger Originaltreue.

## Kontextkamera, Bewegung und Innenräume – Zielvorgabe 18.10.2026
- Gemeinsame Gebäude-/Stockwerksdaten bestimmen Kamera, Renderauswahl, Bewegung und Aktionen; keine widersprüchlichen Haus-/Floor-Heuristiken pro System.
- Außen Übersicht, bei erreichbarem Eingang/Aktionsbereich sanfte Annäherung, innen aktives Stockwerk passend zum Bildschirm fokussieren und umgebende Gebäude/inaktive Floors verbergen. Verborgene Darstellung darf Kollision/Support nicht abschalten.
- Shift und Kontext LAUFEN/RENNEN ermöglichen Rennen nur draußen; Türvorzone, Treppen, Innenraum und Aktionen erzwingen Gehen. Bestehende Eingabe-/Kollisions-/Recovery-Guards erhalten.
- Ausgänge, verbundene Treppen und verfügbare Aktionen nur bei erreichbarer Nähe dezent hervorheben; keine dauernden Blinkflächen oder Marker durch Wände.
- Jedes tatsächliche Gebäude erhält einen einfachen sicher begehbaren Innenraum mit passendem Boden, bei fehlender Ausstattung mindestens eigenem Holzboden. Geschosse/Zugänge explizit verbinden; Originalmöblierung nicht erforderlich. Keine stillen Lücken wegen fehlender Originalhülle.
- Verbindliches Design: docs/superpowers/specs/2026-10-18-context-camera-interiors-design.md; Ausführungsplan: docs/superpowers/plans/2026-10-18-context-camera-interiors.md. Neue Funktionen gelten erst nach Umsetzung/Abnahme als vorhanden.

## Originalnähe und modulare Register – Präzisierung18.10.2026
- Im Original zugängliche Innenräume wiedererkennbar adaptieren: Raumorganisation, wenige prägende Einbauten und Materialcharakter aus belegten Referenzen übernehmen; Details vereinfachen. Ein bloßer generischer Holzboden ist dafür nur ein vorläufiger Pilot, keine fertige Innenraumabnahme.
- Im Original nachweislich nicht zugängliche Gebäude im Projekt begehbar machen und zunächst leer mit Holzboden lassen. Ungeklärte Originalzugänglichkeit bleibt unknown; fehlende Exportdateien sind kein Nachweis einer geschlossenen Tür. Story/RDO-Ausgabe und Evidenz getrennt führen.
- Je Gebäude eigener Ordner unter data/reference/valentine/buildings/; je Minigame eigener Ordner unter data/reference/minigames/. Registry ist Index, Detaildateien sind jeweils einzige Inhaltsquelle. Code-/Layout-Migration siehe docs/planning/Gebaeude-Minigame-Register-2026-10-18.md.
- Minigame-Regeln/Varianten nicht mit Gebäude-/Floor-/Aktionskoordinaten duplizieren. Geplante Spiele und noch nicht angeschlossene Kataloge nicht als verfügbar melden.

## Code Guard
- Bei jedem Event-Listener (speziell Keydown wie 'E' für POI-Interaktionen, 'Tab', 'Escape' oder DOM-Clicks) sind strikte Null-Checks und defensive `try...catch`-Blöcke Pflicht.
- Kein unhandled Exception darf den Input- oder Simulations-Loop einfrieren.
- Unbekannte oder fehlende Menü-Kategorien müssen immer auf ein sauberes Fallback-Menü mit Schließen-Funktion zurückgreifen.

## Build Gate
- Jeder Agent-Task und jede Code-Modifikation schließt zwingend mit `npx pnpm -r build` ab, um TypeScript- und Bundling-Fehler sofort abzufangen.


## Präzise Anforderungen an Benutzer-Zuarbeit
- Jede benötigte OpenIV-Datei mit belegtem Originaldateinamen, vollständigem bekannten Archivpfad, Exportbefehl/Format, absolutem lokalen Zielordner und erwarteten Ergebnisdateien anfordern. Zielordner vorab anlegen, wenn möglich; kurze Erfolgskontrolle beifügen.
- Bei unbekanntem Originalnamen ausschließlich einen Identifikationsauftrag mit klarem Screenshot-/Textziel geben. `[FLAG: Data Missing]` beibehalten; Lookup-Hashes niemals als vermutete Dateinamen ausgeben.
- Erledigte Lieferungen ausdrücklich als erledigt führen und nicht erneut pauschal anfordern. Technische Kandidatenlisten sind keine Exportaufträge für unbekannte Dateien.


## Innenausstattung: Grafikstil – Benutzerpräzisierung 18.10.2026
- Einfache Spielgeometrie bleibt erlaubt, die sichtbare Innenausstattung soll jedoch denselben texturierten, realistischen Materialcharakter wie die importierten Mapgebäude haben. Untexturierte Block-/Bauplanoptik erfüllt diese visuelle Vorgabe nicht.
- Verfügbare Originalmodelle beziehungsweise belegte Teile davon als eigenständige Runtime-Varianten mit originalen UVs und Albedo-Texturen übernehmen. Unnötige Teile/Details entfernen und Geometrie konservativ reduzieren; tatsächliche Reduktion messen, kein pauschales Prozentziel erzwingen.
- Originalquellen unverändert erhalten; eigene Auswahl, Platzierung, Skalierung, Ersatzgeometrie und vereinfachte Kollision kennzeichnen. Echte Originalmodelle von eigener Geometrie mit Originaltexturen unterscheiden. Unbekannte Modell-/Archivzuordnungen bleiben [FLAG: Data Missing].
- Referenzimplementierung und Quellenregister: data/reference/valentine/buildings/smithfields-saloon/visuals/. Bilder allein ersetzen keine drehbaren 3D-Modelle.

## Kooperative Editor-/Agentenübergabe
- Vor Schreibarbeit `node scripts/gemini-handoff.mjs status` im betroffenen Checkout prüfen. Bei owner=gemini schreibt Codex dort erst nach Rückgabe weiter; Gemini analog nur bei eigener Zuständigkeit. Fehlender Marker bedeutet Codex, defekte Marker klären.
- Vorbereitung ist keine Aktivierung. Vor Wechsel bisherigen Agenten stoppen; Details in docs/runbooks/agent-handoff.md. Die Markierung ist eine kooperative Absprache, keine Betriebssystem-Schreibsperre.

## Linear-Abschlussdokumentation
- Dokumentiere sichtbare Änderungen (UI, 3D, Welt, Karte) beim Abschluss in Linear immer mit Screenshots (bei rein internen Code-/Backend-Fixes kurz begründen).

## Zentrale Shortcuts-Konfiguration (Konfliktschutz)
- Neue Shortcuts in Planung, Linear oder Code müssen vor der Implementierung im zentralen Register `packages/shared/src/shortcuts.ts` in der passenden Gruppe angemeldet und über `npx pnpm shortcuts:check` konfliktgeprüft werden (`docs/runbooks/shortcuts-governance.md`). Doppelbelegungen in überlappenden Scopes und das Überschreiben fester Spieltasten (`WASD`, `Leertaste`, `Shift`, `Escape`, `Tab`, `Enter`, Pfeiltasten) sind unzulässig.
