# Valentine: flÃ¤chenweiser Level-Design-Durchlauf27.10.2026

Benutzerbefund: CMD-Fassung bleibt hÃ¤ufig hÃ¤ngen, einzelne Treppen schwer
begehbar, AuÃŸenwelt brÃ¤unlich/karg. PrioritÃ¤t nach erneuter Benutzerkorrektur:
ganze Ortsbereiche bearbeiten, keine weitere Konzentration auf die Kirche.

## Referenzen und umgesetzte Bereiche

P1: Bahnhofsvorbau entlang der ganzen Fassade mit gemessenen zusÃ¤tzlichen
Endtreppen. P2/P3: AuktionshÃ¶fe mit breiteren ZugÃ¤ngen, verbundenen Holzebenen
und eigenem Torportal. P4: Livery mit vorhandenem Holz-Albedo als neuem
Fassadenmaterial; Hof- und KoppelzÃ¤une bleiben mit freien DurchgÃ¤ngen.
Camp-Fotos24.10.: Wagen/Zelte erhalten; Fass-, Vorrats- und Sackgruppen ergÃ¤nzt.
Nord-/Westhang und OrtsrÃ¤nder:535 eigene BÃ¤ume und154 nicht blockierende
Unterwuchsgruppen; Wald auÃŸerhalb der Grenze bleibt unzugÃ¤nglich.

Eigene Ausstattungswahl und rÃ¤umliche Anpassungen bleiben authored-gameplay.
Originaldateien, Original-TRS und Quellzuordnungen bleiben erhalten.
Vorhandene Fotoauswertung174 Bilder wurde wiederverwendet, die Fotostationen
und Camp-Bilder erneut herangezogen; keine Behauptung eines erneuten einzelnen
Detailaudits aller174 Dateien. Bildnachweise liegen lokal unter User-Intake.

## Gemeinsame Spielbarkeits- und Materialkorrekturen

TÃ¼ren mÃ¶glichst2.4m, mindestens2.2m; AuÃŸenlÃ¤ufe2.4m, Innenstiegen2m breit.
Ã–ffnungen im verbundenen Oberboden passend angepasst. Zu steile AuÃŸenlÃ¤ufe
verlÃ¤ngert; reale GelÃ¤ndelandung gesampelt. Westzugang am Saloon zur StraÃŸe
gewendet, damit der General Store seine WÃ¤nde behÃ¤lt. Veranda-DurchlÃ¤sse werden
an allen tatsÃ¤chlich kreuzenden Treppen ausgerichtet. Sichtbare texturierte
Stufen/Decks und glatte separate Spielkollision; Gehen in EingÃ¤ngen/InnenrÃ¤umen/
Treppen auf3m/s reduziert. Keine zusÃ¤tzliche Dekorationskollision auf Stufen.

Sollumz_RDR3e4ddd0cc4e809843e09538baf32f1014fb301aa:
shader_materials_RDR.py/RDR_create_terrain_shader und meshhelper.py/
get_color_attr_name abgeglichen. Blender Color1 benennt Kanal0, unsere Mischung
las COLOR_1. Nun erster exportierter Kanal plus ursprÃ¼ngliche Lookup-Maske;
Ã¤ltere GLBs ohne Kanal0 behalten ausdrÃ¼cklich den bisherigen Fallback.
Das ist eine angenÃ¤herte Materialvorschau, keine vollstÃ¤ndige RAGE-Replikation.
CodeWalker485d56bec00262ed7fa472261cce7bbc6202b96e bleibt Transformreferenz;
kein neuer YBN-BinÃ¤rparser und keine vorgetÃ¤uschte GUI-Abnahme.

Neutralere Tagesbeleuchtung/Nebel und explizite eigene Anpassung der vorhandenen
Gras-Albedos; Erde und GebÃ¤ude werden nicht pauschal grÃ¼n gefÃ¤rbt. Eigener
Mindest-Albedo-Wert verhindert pechschwarze TerrainflÃ¤chen. Konfiguration:
data/reference/valentine/level-design.json. Die Ãœbergangsgeometrie wird zentral
mit scripts/repair-level-access.mjs erzeugt; diesen Schritt nach einem erneuten
Innenraumkatalog-/Livery-Aufbau ausfÃ¼hren.

## PrÃ¼freihenfolge

Vorher:20 Fehler bei372 seitlichen und geraden DurchgangsprÃ¼fungen; Treppen
auf der Mittellinie allein waren bereits erreichbar. Eigene Saloon-Verandabarre
war falsch zentriert. Neue Tests fÃ¼r off-centre Durchlass und Terrainkanal
waren vor der Korrektur rot.380 Clienttests und16 Generator-/Terraintests grÃ¼n,
Gesamtbuild grÃ¼n. Frische Gesamtbilder, erweiterte DurchgangsprÃ¼fung und reale
GebÃ¤ude-/Ortsrundenabnahme werden darunter mit ihren Ergebnissen ergÃ¤nzt.

Karten-Gesamt-Done wird daraus nicht ungeprÃ¼ft abgeleitet. H4R-27/28/29/47.

## Zusammenhängende Spielfläche

Zusätzlicher flächenweiter Befund: native Renderflächen und alte Ergänzung
zeigten harte Platten-/Materialkanten und tiefe schwarze Terrainrisse. Jetzt
liegt eine eigene zusammenhängende1m-Spielfläche innerhalb der bestätigten
Grenze:334.930Bodendreiecke, Quellhöhen geglättet, Gebäude-/Zugangsbereiche
geschützt. Originale25Terrain-GLBs unverändert erhalten und als Quellinventar
im Manifest geführt; Tag terrain:authored-replaced schließt sie in der
Spielszene von Render-/Support-Doppelzuständigkeit aus. Kein Originalimport
überschrieben, keine originalgetreue Kollisionsrekonstruktion behauptet.

Gras/Erdmischung verwendet vorhandene Original-Albedos und eigene weiche
Hof-/Wiesenmasken. Straßen und Schienen folgen weiter den belegten Verläufen.
Eigene Außenobjekte werden aus derselben Höhenfunktion gegründet. Hintergrund
bleibt dekorativ; leichte eigene Umgebungsaufhellung vermeidet schwarze
Flächen jenseits der Grenze. 384/384Durchgangsprüfungen auf der neuen Fläche
grün;49frische Sektor-/Landmarkenbilder ohne Browser-/Shaderfehler.

## Frische Endprüfung und Lieferung

380 Clienttests, 16 Generator-/Terraintests und npx pnpm -r build grün.
33/33 Gebäude mit realem Mauslauf: Terrain, Treppe, Eingang, Innenraum,
Ausgang und zurück auf Terrain; Aggregat survey-delivered-aggregate.json.
Der Zweitsaloon-Test startete zunächst irrtümlich im benachbarten Frachtgebäude.
Korrigierter Start 1m statt2m vor der Rampe, danach komplett grün; keine
Gebäudekollision für einen fehlerhaften Test entfernt. Fünf verbundene
Obergeschosse frisch hinauf und zurück grün: floors-delivered-surface/report.json.
384/384 seitliche/gerade Durchgänge; 49 gesichtete Sektor-/Landmarkenbilder.

Auslieferung: D:/Projects/RDO-RPG/data/runtime/valentine/map-preview-2026-10-27.
Version valentine-level-repair-2026-10-27, eigenständiger Produktionsbuild mit
lokalen Assets. Start-Valentine-Karte.cmd und der bisherige24.10.-Starter
starten beide diese Fassung. Main-Quellstand und alte24.10.-Fassung erhalten.
Neue Kartenarbeit ist lokal und nicht automatisch nach GitHub veröffentlicht.

Die Darstellung ist eine eigene vereinfachte2,5D-Adaption mit Originaltexturen,
keine vollständige Originalterrain-/YBN-/RAGE-Rekonstruktion. Wald außerhalb
der Spielgrenze bleibt dekorativ. Visuelle Benutzerabnahme bleibt separat.

Produktionsprüfung nach frischer Paketierung: passed=true, keine DEV-Hooks,
WASD/Shift-Bewegung sichtbar (416333 Bildpunkte), Kontextmenü
und Escape grün, keine JS-/Assetfehler. Beleg: level-repair-2026-10-27/production/report.json.

Ortsrunde:33/34 Zielstopps in verknüpften physischen Laufsegmenten erreicht,
6 dokumentierte Initial-/Wiederaufnahme-Positionierungen. Rückweg zum Bahnhof
durch parallelen Workspace-Build/Vite-Neuladen am27.10.,19:32:56 unterbrochen
(DEV-API während Seitenneuladen nicht vorhanden), nicht als komplett grün zählen.
Keine weiteren Mapänderungen daraus abgeleitet. Getrennte33-Gebäude-,5-Floor-,
384-Durchgangs- und Produktionsprüfungen oben sind vollständig grün.

Fortsetzung spät am27.10.: docs/planning/Valentine-Livery-Browserfeedback-2026-10-27.md. Stall-/Anbau-Korrekturen geprüft, Baustellenposition vom Benutzer abgelehnt und noch offen.

Rohbau-Fortsetzung: Benutzer best�tigt Richtung General Store; Lage jetzt aus registriertem Kartenumriss abgeleitet. Rund3m Seitendurchgang real durchlaufen. Aktueller Detailstand im Livery-Browserfeedback-Dokument; fr�here offene Ortsfrage ist beantwortet.
