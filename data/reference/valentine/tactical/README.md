# Valentine-Taktikatlas

Der Katalog in [atlas.json](atlas.json) verwendet die nummerierte Gebäudezeichnung und das Sektorbild unter `docs/planning/Valentine Map/`. Beide Bilder haben dasselbe 955 × 1073-Pixel-Raster. Der Export prüft ihre SHA-256-Prüfsummen und verwendet eine eigene affine Transformation von Bildkoordinaten nach Three-XZ in Metern.

Fünf Landmarken bestimmen die Transformation (#1, #5, #11, #16 und #22). Sechs weitere prüfen sie unabhängig (#4, #6, #8, #13, #19 und #29). Das Weltgegenstück ist jeweils die XZ-Mitte der höchsten LOD der tatsächlich platzierten GLB. Die größte Abweichung der Kontrollpunkte beträgt 2,57 m. Das 3-m-Limit entspricht der vorhandenen Grenzkalibrierung in [boundary-anchors.json](../boundary-anchors.json). Diese verwendet ein separates Bild. Bei den übrigen Referenzen prüft der Export den Abstand des Plansymbols zur Modellhülle. Offene Zuordnungen sind einzeln begründet.

Die entlang des roten Strichs übernommenen Sektoren sind authored-gameplay. C behält den Namen aus der Legende und die Lage aus dem Sektorbild. Für begehbare Ziele zählt die bestätigte Spielgrenze. Atlasmarken und Eingangskandidaten ersetzen keine Kollisions- oder Routensuche.

Der Export liest die aufgelöste lokale Basis-Szene aus `data/runtime/valentine/verified-scene/`. Das 4-m-Höhenraster verwendet die wirksame, aus Originalhöhen und authored Grading kombinierte Landschaft mit der Steigungsgrenze der laufenden Welt. Durch die neue Geländeoberfläche ersetzte Kacheln werden übersprungen. Nullwerte markieren fehlende Höhen. Die Zellmaske lässt auch Zellen aus, deren Höhenkanten sich mit zwei Dreiecken nicht ausreichend wiedergeben lassen. Die Modelldaten liefern vereinfachte Baukörper mit gemessener Höhe. Der Client ergänzt Geschosse, Öffnungen und Aktionen aus dem effektiven Gebäuderegister. Bei Profilen gelten die dort geladenen Platzierungen, die freigegebenen Änderungen und die Verfügbarkeit von Aktionen. Bei einer inkompatiblen Manifestversion, Profil-Prüfsumme oder Placement-Geometrie bleiben die betroffenen Geometrien und Eingangsziele aus.

Nach einem lokalen Monorepo-Build regenerieren und prüfen:

```powershell
node scripts/build-valentine-tactical-atlas.mjs
node --test scripts/build-valentine-tactical-atlas.test.mjs
npx pnpm --filter @rdo-rpg/client test -- src/game/tactical/TacticalAtlas.test.ts
node scripts/e2e-valentine-tactical-atlas.mjs http://127.0.0.1:4318
```

Der Routenexport liegt neben dem Laufzeitatlas und ist an dessen Hash und an das Szenenmanifest gebunden. Er zerlegt die vorhandenen Straßenachsen an Kreuzungen und innerhalb der belegten Straßenbreite an Endanschlüssen. Schienen sind keine Fußroutenquelle. Der Bake prüft Grenzabstand und Gelände in Schritten von 15 cm. Das Ergebnis enthält Kantenkandidaten. Der Client prüft vor der Ausgabe jede verwendete Kante gegen die wirksame Kollisionsgeometrie, den geladenen Chunk und den Boden derselben Sitzung. Gebäudeziele führen bis vor einen verfügbaren Registereingang. Die lokale Route wird nach einer Verbindungsunterbrechung neu geprüft.

```powershell
node scripts/build-valentine-tactical-routes.mjs
node --test scripts/build-valentine-tactical-routes.test.mjs
npx pnpm --filter @rdo-rpg/client test -- src/game/tactical/RoutePlanner.test.ts src/game/tactical/RouteState.test.ts
node scripts/e2e-valentine-tactical-map.mjs --scenario routing --origin http://127.0.0.1:4318
```

Fehlen im Worktree Spielfigur, Pferd oder Visualisierungsdaten, kann das Routing-Szenario diese Dateien mit `--runtime-root <absoluter Pfad zu data/runtime>` aus dem vorhandenen lokalen Projektbestand lesen.
