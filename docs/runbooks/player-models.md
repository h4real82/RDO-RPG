# Figuren und Pferde: lokale 3D-Auswahl

Stand 19.10.2026 · H4R-97 · alle16 lokalen Modelle vorhanden: zwei Referenzen und14 abgeleitete Varianten; Gameplayintegration und Benutzerabnahme offen.

## Modellordner

Aktive Runtimebasis:
`C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG/`

- Rohquellen: `data/raw/player-models/characters/cowboy-01/` bis `cowboy-08/`; entsprechend `horses/horse-01/` bis `horse-08/`.
- Runtime: `data/runtime/player-models/characters/cowboy-01/model.glb` bis `cowboy-08/model.glb`; Pferde: `data/runtime/player-models/horses/horse-01/model.glb` bis `horse-08/model.glb`.
- Ordner sind lokal angelegt und ignoriert. Quellprojekt, Texturen, Referenzen und Erzeugungsrezept beim jeweiligen Rohmodell erhalten. Selbstständige GLB mit eingebetteten Texturen ins Runtimeverzeichnis exportieren.
- Keine Binärmodelle/Texturpakete in Git, keine automatische Cloudverteilung. Der normale Vite-DEV-/Previewserver reicht ausschließlich den expliziten Runtimeordner unter `/runtime/player-models/` aus; `data/raw` bleibt privat. Öffentliche Auslieferung ist später separat zu konfigurieren.

Der Katalog ist `apps/client/src/app/ModelRoster.ts`: acht stabile IDs je Kategorie. Dateien werden beim Öffnen der Charakteransicht neu geprüft; nach neuem Export die Ansicht erneut öffnen. Vorhandene Dateinamen allein genügen nicht: erst erfolgreich geladenes nicht leeres GLB aktiviert die Kachel. Fehlende/defekte Dateien bleiben gesperrt. Keine falschen Erfolgsmeldungen oder endgültigen Billig-Ersatzfiguren.

## Gestalterische Vorgabe

Realistischer Western um1890, optisch an RDR2 orientiert, eigene Figuren mit natürlicher Anatomie und glaubwürdigen Proportionen. Cowboys/Cowgirls mit ausmodellierten Gesichtern/Händen, gefalteter Kleidung, Hutkrempen, Lederstiefeln, Gürtel/Holster und getrennt lesbaren Stoff-/Leder-/Metallmaterialien. Pferde mit plausiblen Muskeln, Kopf, Beinen/Hufen, Mähne, Schweif sowie Zaumzeug und Sattel. Keine blockigen Primitive oder stark reduzierte Low-Poly-Silhouetten als finale Assets. Vergleich in Nahansicht von vorn, hinten und beiden Seiten; Texturen dürfen Formfehler nicht verdecken.

Arbeitsbudget pro Modellausgabe: ca.40–100k Dreiecke für Menschen,30–80k für Pferde;2K-PBR-Texturen nach sichtbarer Detailgröße. Das ist ein Zielbudget, keine Behauptung fertiger Qualität. Preview zunächst ohne Animation/Rig erforderlich; spätere Bewegung/Reiten benötigt gesonderte saubere Topologie, Rig und Animationen. GLB2.0, Metermaß, Y-up, Bodenpivot, eingebettete Materialien/Texturen, zunächst ohne zusätzlichen Draco-/KTX2-Decoderbedarf. Originale bewahren, Runtime danach optimieren.

Empfohlener erster Qualitätsdurchlauf: eine vollständige Cowboyfigur und ein gesatteltes Pferd prüfen, erst danach acht Varianten je Kategorie produzieren. Die acht Kacheln sind Kapazität, keine Behauptung vorhandener acht Originalmodelle. Individuelle Identitäten, Kleidung/Fellvarianten und Anzahl nach dem Pilotvergleich festlegen.

## Auswahlverhalten

- Eine ausgewählte Kachel je Kategorie; roter Rahmen; Rotation eine Umdrehung in120 Sekunden. Alle anderen Modelle behalten ihren Winkel.
- Gemeinsame WebGL-Zeichenfläche je Kategorie statt16 eigener Kontexte. Modelle werden automatisch eingepasst und neutral beleuchtet.
- Auswahl gilt für die Vorschau und wird lokal je Konto-ID/Gast getrennt gespeichert. Dies ist noch keine servergespeicherte Charakterausstattung und tauscht die Spielfigur in der Welt noch nicht aus.
- Systemeinstellung und Menüeinstellung für reduzierte Bewegung stoppen die Rotation. Unsichtbare Seite/ausgeblendeter Katalog rotieren nicht weiter. Beim Routenwechsel werden Listener, GPU-Ressourcen und Frames aufgeräumt.

## Aktueller Erzeugungsblocker

Der einmalige fal.ai-Konto-Check für Mongo Peter meldete `balance_exhausted`. Keine Generierung, Uploads, bezahlten Wiederholungen oder Kontowechsel ausgeführt. Für die gewünschte detaillierte KI-Erzeugung muss dort Guthaben bereitstehen oder es müssen geeignete selbst erstellte/lizenzierte GLBs lokal vorliegen. Ein Vorschaubild allein ist kein3D-Modell. Keine Modelle als fertig melden, bevor GLB und visuelle Abnahme vorliegen.

## Validierung

`ModelRoster.test.ts` prüft stabile Pfade und Rotation nur bei Auswahl/ohne Reduced Motion. `scripts/e2e-model-selector.mjs` benutzt bewusst synthetische GLBs ausschließlich als Rendererfixture: echte GLB-Ladung, roter Rahmen, Wechsel und Stillstand der anderen Kachel, fehlende Dateien gesperrt, lokale Wiederherstellung, Reduced Motion und Menü-Teardown. Diese Testkörper werden nicht auf Platte als Cowboy-/Pferdemodelle bereitgestellt und belegen keine Assetqualität.

Pflicht: `npx pnpm -r build`; Clienttests und bestehende Konto-/Stitch-Browserchecks nach Integration. H4R-97 bleibt offen bis echte Modelle erzeugt und mit dem Benutzer visuell abgenommen sind.

## Frische Prüfung 19.10.2026

180 Clienttests in49 Dateien bestanden, Workspace-Build bestanden. Neuer Modell-Browserlauf sowie bestehender Stitch-Lauf und alle fünf Konto-Browserfälle bestanden. Zusätzlich echter Randfall beim Entfernen von Bestätigungstokens auf doppeltem Slash-Pfad korrigiert und im bestehenden Konto-Browsertest abgedeckt.

`node tools/prepare-player-model-folders.mjs` legt die16 Roh-/Runtimeordner reproduzierbar an und prüft GLB2-Header vorhandener Dateien. Aktuelles Ergebnis: **0/16 Modelle vorhanden**, keine Generierung durchgeführt. Die technische Prüfung verwendet ausschließlich synthetische Netzwerkanworten/GLBs und bescheinigt ausdrücklich keine fertigen Cowboy-/Pferdeassets.

Preview auf4180 mit aktualisierter Vite-Runtimeanbindung neu gestartet. Kein Commit/Push, keine Migration oder öffentliche Veröffentlichung in diesem Folgeschritt.


## Modellimport19.10.2026 nach Sketchfab-Anmeldung

Zwei offizielle GLB-Downloads lokal integriert, jeweils ohne Geometrie-/Texturänderungen. Provenienz und SHA256 versioniert in `data/reference/player-models/sources.json`, zusätzlich im jeweiligen ignorierten Roh-/Runtimeordner.

- `cowboy-01`: Western Cowboy (Rigged), human being/stevedaman, CC BY4.0,5.356.268Bytes,35.310Dreiecke, ein Rig und ein Animationsclip,2K-Download.
- `horse-01`: Animated Rigged Horse With Saddle, Ayan/ayanahmadbutt, CC BY4.0,2.088.520Bytes,32.124Dreiecke, ein Rig und ein Animationsclip,1K-Download.
- Beide GLBs selbstständig mit eingebetteten Bildern, keine erforderlichen Decodererweiterungen. Quellen als Rohdateien bewahrt, Runtimekopie nur in `model.glb` umbenannt. Keine Binärdateien gestaged oder gepusht.
- Namensnennung und Lizenzlink unter den Kacheln. In der Vorschau wird der erste Animationsframe als feste Pose genommen; keine Gliedmaßenanimation im Menü. Nur die ausgewählte Vorschau dreht sich. Kein Wechsel der Spielfigur in der Welt implementiert.
- Beim echten Rendercheck CSS-Fehler gefunden und behoben: allgemeines `button span { float:right }` gab der leeren Vorschaufläche Breite0. Explizit float:none, width100%, margin0; Regression prüft nun tatsächliche zeichnbare Fläche. Frühere reine Winkeltests hätten diesen sichtbaren Fehler nicht erkannt.
- Frischer Browsertest mit tatsächlichen lokalen Dateien: beide verfügbar, rotierende Auswahl, nichtleere Vorschauflächen, zwei CC-BY-Verweise, mobil390px ohne horizontalen Überlauf, keine Pageerrors. Desktopbilder gesichtet unter `data/runtime/valentine/account-evidence/real-*-final.png`. Separater synthetischer Auswahl-/Stillstands-/Dispose-Test ebenfalls bestanden. Benutzerabnahme der Detailqualität, weitere14Modelle und Gameplay-Rigs bleiben offen.

Die älteren0/16-Angaben oben sind der frühere Stand vor dem Download. Aktuell2/16Dateien vorhanden. Das fehlende fal-Guthaben blockiert diese beiden fertigen Downloads nicht.

Der Cowboy-Clip `mixamo.com` enthält nur einen Zeitpunkt (Dauer0) und zeigt weiterhin die Quell-T-Pose. Er ist kein Nachweis einer Laufanimation. Der Pferdeclip hat ca.1,042s Dauer, wird im Menü aber bewusst nicht abgespielt. Gameplayanimationen und Rig-Kompatibilität sind separat offen.

Nach Import: 180 Clienttests/49Dateien und Pflichtbuild bestanden. Kein Commit/Push.


## Acht Varianten je Kategorie · Benutzerfolgeauftrag19.10.2026

Alle16Runtime-GLBs sind vorhanden und im Browser tatsächlich gerendert. Sieben Cowboyvarianten nutzen unterschiedliche Kleidungsfarben und Proportionen;03/05 schmaler bzw. größer,04/08 kräftiger.02/04/08 verbreitern die vorhandene Hutgeometrie,06/07 entfernen ausschließlich die über Positionsnähte identifizierte zusammenhängende Hutkomponente (814Dreiecke). Kopf und Haut bleiben erhalten. Farbmasken werden aus UV-Dreiecken der Kleidungsgruppen gerastert, Albedo-Details/Falten bleiben erhalten.

Sieben Pferdevarianten: Rappe, Schimmel, Fuchs, Falbe, kräftiger Dunkelbrauner, kleines Palomino, großer Kohlfuchs. Fell- und Sattel-/Besatzmaterialien umgefärbt; keine neu erfundene Sattelgeometrie. Skalierung als zusätzlicher glTF-Szenenknoten erhält Skeletthierarchie. Die Galerie verwendet eine gemeinsame Referenzgröße je Kategorie, damit Größenunterschiede nicht durch individuelle Einpassung verschwinden.

Reproduzierbar mit `python tools/create-player-model-variants.py`; Parameter einzige Inhaltsquelle in `data/reference/player-models/variants.json`. Erhaltene Originalquellen per SHA256 prüfen; fremde lokale Modelle nicht überschreiben. Ersetzte/unreferenzierte Bild-/Attributbuffer werden entfernt, ohne Rigs/Animationen zu löschen. Versionierte Provenienz jetzt für alle16 Dateien unter `data/reference/player-models/sources.json`. CC-BY-Änderungsvermerk unter den Kacheln; Originalautoren bleiben genannt.

Rotationsursache im tatsächlichen Benutzer-Chrome festgestellt: Kamera-/Menüanimationen reduzieren war aktiviert. Diese globale Einstellung bleibt bestehen. Je Kategorie eigener Modelldrehung-Start/Pause-Schalter, mit sichtbarem Grund für automatischen Stillstand. Explizites Starten erlaubt die langsame Rotation der jeweiligen Auswahl; andere Modelle stehen still. Die manuelle Freigabe gilt für die aktuell geöffnete Ansicht und überschreibt nicht die globale Accessibilityeinstellung.

Validierung: alle16 echtenGLBs geladen und Screenshotreihen gesichtet (`variants-cowboys.png`, `variants-horses.png` im ignorierten Evidenzordner).3Python-Assettests prüfen gültige Indizes/eingebettete Bilder/erhaltene Rigs, genau814entfernte Hutdreiecke bei zwei Modellen, unveränderte Originale und16unterschiedliche Dateien.9gezielte Clienttests bestanden. Synthetischer Browsertest zusätzlich um explizites Starten/Pausieren trotz ReducedMotion erweitert. Pflichtbuild bestanden. Vollsuite hatte während paralleler Gebäudearbeit einen unabhängigen Registry-Zähltestfehler (31erwartet/35aktuell); kein Nachweis eines Modellfehlers und keine blinde Anpassung fremder Gebäudeabnahme.

Keine Lauf-/Reitanimation neu erstellt, kein Weltfigurwechsel oder Cloud-Speichern der Auswahl, kein Commit/Push und keine Binärassets in Git. H4R-97 bis visueller Benutzerabnahme offen.
