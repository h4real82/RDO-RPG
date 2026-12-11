# H4R-27 / H4R-28 / H4R-29: freigegebene Valentine-Grenze

Spec: D:/Projects/RDO-RPG/docs/Valentine-Kartenumfang-2026-10-17.md. Benutzerfreigabe liegt vor. BASE ff200263, bestehende nicht committete Remediation fortführen.

1. Bildregistrierung: mindestens drei nicht kollineare originale Gebäudeanker, unabhängige Kontrollpunkte, Restfehler und Strichbreite; Original-SHA prüfen. Rote Linie deterministisch erfassen, Pixelkontur und Weltkontur mit Provenienz speichern. Keine Assets verschieben.
2. Gemeinsamer Grenzvertrag: vollständige Bewegungssegmente inklusive Spielerradius prüfen; konkave Ausbuchtungen, ungültige Zahlen und Randfälle testen. Client blockiert vor Terrainabfrage; Inspektor zeigt die Grenze, Kulisse bleibt gerendert.
3. Autoritative Grenzprüfung im expliziten Quell-Koordinatenraum: Legacy-Pixelraum nicht mit Metern vermischen. Server-Bewegungsabsicht begrenzen und Socket-Test. Diese Grenze ersetzt keine noch fehlende Server-Terrain-/Gebäudekollision oder Multiplayer-Migration.
4. Abdeckung: tatsächliche Gebäude-Bounds und vorhandene Terrainquellen gegen die Gesamtfläche prüfen. Fehlende Quellen mit Flags, exakte Namen nur mit Beleg. Benutzer-ToDos und Linear aktualisieren.
5. Frische Tests, Browserbeleg, abschließender Review und zwingend npx pnpm -r build. Offene Gelände-/Material-/Multiplayer-Abnahme nicht als Done ausgeben.

Tests vor der jeweiligen Implementierung ausführen (RED/GREEN). Keine Commits oder Veröffentlichungen Teil dieses Auftrags.
