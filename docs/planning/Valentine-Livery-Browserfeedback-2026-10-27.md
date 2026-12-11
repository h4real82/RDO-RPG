# Livery, Anbau und Rohbau – Browserkorrekturen 27.10.2026

Benutzerbefunde: Bretter verdecken den Händler, schlechte einheitliche Holzoptik;
falsches freistehendes Nebengebäude; fehlende Hausbaustelle.

## Umgesetzt und geprüft

- Stall: Erdboden statt durchgehender Holztextur, getrennte Holzrollen,
  niedrigere1,05m-Trennwände mit offenen Schienen; breitere Mittelgasse.
  Händler/Theke/Interaktionspunkt außerhalb der Boxentrennwände.
- Innenmöbel in den bestehenden OcclusionController aufgenommen; Boden bleibt
  getrennt. Hohe Möbel vor/neben Figur blenden auf0,15 aus, depthWrite=false.
  Entladen entfernt die jeweiligen Gruppen wieder aus dem Controller.
- Schmiede: an seitlicher Livery-Wand angeschlossener8x11m-Anbau mit offenem
  Frontbereich, Pultdach und Schornstein. Gemeinsame Koordinaten bestimmen
  Darstellung, Kamera, Boden, Wände und Zugang. Geometrisch anschließende,
  nicht überlappende Raumflächen im Registry-Test geprüft.
- P4/RDR2_YQ9DIZ6CU0.jpg und P4/RDR2_b92i5O7KOV.jpg direkt angesehen;
  bestehende P4-Kontaktübersicht zusätzlich geprüft.
- Materialbefund direkt am generierten GLB: Holz/Dach/Schilder hatten
  metallicFactor=1. Jetzt0 für texturierte Holz-/Stoff-/Boden-/Dachflächen,
  Metallteile bleiben gesondert. Vier erzeugte Assets per NodeIO geprüft.

## Rohbau: Lagekorrektur nach Benutzerhinweis

Benutzer: n�her zum General Store; nach Kartenumriss ausrichten. Die zuvor
abgeleitete Tr�mmerposition wurde verworfen. Ma�geblich ist jetzt der kleine
Umriss unmittelbar westlich des General Stores in RenderGrenze.jpg, nicht die
fiktive Valentine1926-Karte. Bildhash und Pixelzentrum[553,771] stehen in
north-environment.json#constructionSite.mapEvidence. Vorhandene registrierte
Kartenmatrix aus playable-boundary.json ergibt x=-337,29867,z=-801,16723;
Symbolmessung/Registration mit bis3m Unsicherheit, keine Original-TRS-Behauptung.
Ausgerichtet parallel zum General Store; eigene Geometrie bleibt authored-gameplay.
Bauzustand kommt aus Benutzerbefund/Bildern, nicht allein aus dem Kartenumriss.
Der alte Tr�mmerimport wurde wieder sichtbar belassen, nicht verschoben.

Eigener Holzrahmen mit Teilbeplankung, Geschossbalken, Arbeitsplattform,
Leiter und Holzstapel. Seitlicher Abstand zur General-Store-Spielh�lle3,0005m;
physischer Mauslauf entlang der gesamten21m-Seite bestanden. Aktuelle Bilder
attached-shed.png und unfinished-house.png wurden frisch im Au�enmodus
aufgenommen und angesehen. Benutzer hat die Richtung vorgegeben; keine neue
visuelle Benutzerabnahme oder Gesamtmap-Done daraus ableiten.

## Frische Evidenz

-383 Clienttests/79 Dateien und npx pnpm -r build grün.
-Stall + Anbau real betreten, innen gelaufen und auf Terrain verlassen:
 data/runtime/valentine/test-artifacts/headless-map-2026-10-23/survey-livery-feedback/report.json.
-Realer Mausweg zum Händler und F-Menü mit beiden Rennvarianten;
 Möbeltransparenz separat an hohem Regal bestätigt:
 data/runtime/valentine/livery-feedback-2026-10-27/report.json.
-Neue Innen-/Außenbilder angesehen; diese belegen keine vom Benutzer
 abgenommene Baustellenposition.
-Produktionssnapshot nach Paketierung grün: Bewegung, Kontextmenü/Schließen,
 keine JS-/Assetfehler, keine DEV-Hooks;423.883 veränderte Bildpunkte.
-Paket D:/Projects/RDO-RPG/data/runtime/valentine/map-preview-2026-10-27,
 builtAt2026-10-27T22:04:06.373Z. Starter bleibt Start-Valentine-Karte.cmd.

H4R-27/H4R-47 bleiben In Progress. Keine Veröffentlichung dieses lokalen
Passes und keine Gesamtmap-Abnahme behauptet.

Letzte Paketprüfung mit korrigierter Lage: builtAt=2026-10-27T22:14:01.671Z; Produktionsprüfung grün, 451820 veränderte Bildpunkte, keine JS-/Assetfehler. Gepackter Rohbau-GLB bytegleich zur geprüften Arbeitsfassung.
