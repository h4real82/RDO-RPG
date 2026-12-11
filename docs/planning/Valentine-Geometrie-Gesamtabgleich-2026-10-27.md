# Valentine: gesamtkartenweiter Geometrieabgleich27.10.2026

Auftrag: alle vorhandenen geometrischen Daten, registrierte echte Karte und
Ingame-Fotos mit lokalen Sollumz_RDR-/CodeWalker-Konventionen vergleichen.
Code Runner wird als das zuvor verwendete CodeWalker verstanden.

## Vorgehen

1. Originalimporte und Transformationen gegen lokale YMAP/YTYP prÃ¼fen;
   Koordinaten, Quaternion-Inversion, Skalierung, fehlende Runtime-Bindungen.
2. GebÃ¤udesymbole der echten registrierten RenderGrenze-Karte kartieren;
   alle Ortsbereiche gegen importierte/absichtlich vereinfachte Geometrie
   abgleichen. Valentine1926 bleibt ausgeschlossen; L22 bleibt aus Scope.
3. Native QuellhÃ¶hen gegen aktuelle SpielflÃ¤che rasterweise vergleichen:
   Ãœberdeckungen, LÃ¼cken, Steigungen, ModellgrÃ¼ndungen, StraÃŸen-/GleisÃ¼bergÃ¤nge.
4. Belegte Platzierungs-/Material-/Kollisionsfehler beheben, passende bestehende
   Objekte ergÃ¤nzen; erlaubte eigene Gestaltung zentral/reproduzierbar halten.
5. Frische Sektor-/Detailbilder und physische Laufproben, Client-/Werkzeugtests,
   npx pnpm -r build; Produktionssnapshot erneuern und separat prÃ¼fen.

Originaldateien erhalten. Lokale Referenzversionen: Sollumz_RDR
3e4ddd0cc4e809843e09538baf32f1014fb301aa, CodeWalker
485d56bec00262ed7fa472261cce7bbc6202b96e. Kein interaktiver GUI-Import
oder dekodierte Original-YBN-Kollision behauptet. H4R-27/28/29/47 bleiben
an tatsÃ¤chliche Kriterien gebunden, nicht an Ã¤ltere Done-Vermerke.

## Ergebnisse der Fortsetzung28.10.2026

Originaldaten:110 CMapData-Dateien,169 Originalplatzierungen einschließlich
nachgetragenem geöffnetem Auktionshoftor. Position, invertierte Quaternionbasis
und Skalierung stimmen mit dem bestehenden Sollumz_RDR-/CodeWalker-Adapter
überein.183 verwendete GLB-Assets: keine nicht endlichen Positionswerte.
37 Gebäudekonfigurationen bleiben nahe an zugehörigen Modell-/Kartenbereichen.

Die Konturerkennung lieferte39 Prüfkandidaten, ausdrücklich nicht39 Häuser.
Nach Bildprüfung:21 vorhandene Gebäudezuordnungen,4 ergänzte Kartenumrisse,
1 vorhandener Originalgalgen,10 Text-/Straßenkonturen verworfen. Drei kleine
Symbole im westlichen Bereich bleiben [FLAG: Data Missing], ohne erfundene
Originalidentität. Auswertung: data/reference/valentine/map-symbol-review.json.

Ergänzt wurden ein Haus zwischen Saloon/Arztbereich, ein Nebengebäude am
Nordwesthof und zwei kleine Hinterhofgebäude. Lagen und ungefähre Außenmaße
stammen aus der echten registrierten Karte; Namen, Öffnungen, Höhenanpassung
und einfache begehbare Holzräume sind authored-gameplay. Originalzugänglichkeit
bleibt unknown. Zentrale Konfiguration: map-geometry-repairs.json, reproduzierbarer
Aufbau: scripts/prepare-map-geometry-repairs.mjs. Kein historischer Gebäudename
oder Originalmodell für diese Ergänzungen erfunden.

Das vorhandene Originalmodell val_01_aucgate1m_open wurde aus einer direkten
CEntityDef-Bindung nachgetragen. Quelle/Index/Quaternion/Skalierung und SHA256
stehen in auction-gate-source.json; Generator prüft die Quellen-SHA vor Übernahme.

Terrain:18.489 Rasterpunkte, keine fehlende Spielfläche.7.222 Punkte liegen
außerhalb vorhandener Originaldreiecke und bleiben interpoliert.64 relevante
HD-Metadaten-Bounds,25 vorhandene Originalexports,39 fehlende lokale Originalexports.
Bounds sind keine Mesh-/YBN-Höhenbeweise. Vorhandene Quellflächen weichen nur an
8 Rasterpunkten mehr als0,5m von der geglätteten eigenen Fläche ab, Maximum0,715m.
L22 bleibt aus Scope; fehlende Originaldaten sind kein Export-/Abnahmeblocker
für erlaubte eigene Spielgeometrie.

Zwei Wegabbrüche mit bis3,58m Höhenwechsel pro Meter wurden im Gesamtvergleich
gefunden und durch explizite eigene Straßenprofile mit weichen Böschungen
ersetzt: nördliche Kirchenstraße und südwestliche Randstraße. Regeldatei:
level-design.json#terrainGrading. Nachher0 unzulässige Steigungsabschnitte in
2.998 Straßenmesspunkten. Beide Wege real in12 beziehungsweise10 Mausabschnitten
durchlaufen. Keine abweichend geerdeten Dressing-Objekte an geprüften Basispunkten.

Darstellung:81 unbeabsichtigt metallische Texturmaterialien eigener Ergänzungen
korrigiert, aktueller Befund0. Erd-/Grasmasken für Auktionshof, Livery, Bahnhof
und Hauptstraßenfronten aus den P1–P6-Bildcharakteren gestaltet; keine Originalmasken
behauptet. Eigener Zwei-Albedo-Zweig mit zurückhaltender Makrovariation und
spezifischer Rauheit; Grünverstärkung reduziert. Die normale Materialkarte wird
nach dem Layer-Mix nicht erneut multipliziert. Das tatsächliche WebGL-Fragment
wurde im Browser abgegriffen und der aktive eigene Zweig geprüft; keine
Shader-/JS-Fehler. Originale Gebäude-/Möbeltexturen bleiben gesondert.

Die unveränderten334.930 Bodendreiecke werden auf64m-Zellen verteilt und je nach
Sichtbereich ausgeblendet. Vergleich identischer Ansichten: Livery610.636→340.726,
Hotel/Bank846.362→568.291, Markt524.016→238.238 gerenderte Dreiecke. Zusätzliche
Drawcalls je Beispiel5–7; gleiche Höhen und Dreieckszahl im Quelldatensatz.
Gemeinsame Terrainmaterialien laden ihre Layer-Sampler nur einmal.

## Frische Prüfungen

-397 Clienttests in80 Dateien,151 Pipeline-Tests und20 Generatorprüfungen grün.
-Regressionsfälle für offene Straßenkeile und Straßenprofil-Knick erst rot,
 nach Korrektur grün; Terrain-Sampler-Deduplizierung und Map-Multiplikation geprüft.
-npx pnpm -r build grün.
-37 Gebäude real betreten, innen laufen und wieder auf Terrain verlassen: grün.
-408 gerade/seitliche Durchgangsprüfungen auf endgültiger Fläche: grün.
-Zwei neue Straßenprofile mit echtem Mauslauf: grün.
-56 endgültige Sektor-/Detailbilder aufgenommen und als Gesamtatlas angesehen;
 wichtige Einzelansichten zusätzlich vergrößert geprüft, keine Shader-/JS-Fehler.
-Endgültige Ortsrunde/Produktionspaket werden mit ihren tatsächlichen Ergebnissen
 darunter ergänzt. HMR-Nachrichten paralleler Workspace-Builds werden nur in
 QA-Browsern abgefangen, damit keine laufende Szene neu geladen wird; echte
 Seitenfehler bleiben aktiv erfasst. Keine Spielpositionsänderung daraus.

Belege: data/runtime/valentine/full-map-audit-2026-10-27/,
completion-2026-10-24/release-final/report.json,
test-artifacts/headless-map-2026-10-23/survey-geometry-final/report.json,
level-repair-2026-10-27/clearance-full-map-final.json.

Grenzen: drei kleine Kartensymbole ohne gesicherte Identität,39 lokale
Originalterrainexports fehlen; echte YBN-Kollision und vollständige originale
RAGE-Materialpassagen nicht rekonstruiert. Keine Originaltreue oder visuelle
Benutzerabnahme dieser gesamten Fassung vorwegnehmen.

## Abschließende Lieferung28.10.2026

Endgültige Ortsrunde:38/38 Zielstopps grün, eine einmalige Initialpositionierung
am Bahnhof, danach ausschließlich reale Mausbewegung über alle Gebäudeanläufe,
Hauptstraße und Rückweg zum Bahnhof. Keine Wiederaufnahme-/Zwischenteleports.
HMR-Diagnostik:{"suppressedHotUpdates":11}. Keine Seitenfehler.

Frisches Produktionspaket: D:/Projects/RDO-RPG/data/runtime/valentine/map-preview-2026-10-28,
Version valentine-geometry-repair-2026-10-28, builtAt 2026-10-28T06:23:36.915Z.
Produktionslauf ohne DEV-Hooks: Bewegung, Kontextmenü/Schließen/Escape grün,
419313 veränderte Bildpunkte, keine JS-/Assetfehler.
Start-Valentine-Karte.cmd und der bisherige24.10.-Starter zeigen auf diese Fassung.
Server http://127.0.0.1:4179/. Ältere Snapshots und Main-Quellstand erhalten.
Neue lokale Arbeit nicht automatisch auf GitHub veröffentlicht.

Trotz grünem aktuellem Sicht-/Laufdurchgang keine pauschale Originaltreue- oder
visuelle Benutzerabnahme behauptet. H4R-27/28/29/47 mit frischen Nachweisen aktualisiert.
