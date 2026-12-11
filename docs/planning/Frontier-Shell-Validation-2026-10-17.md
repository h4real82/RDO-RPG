# Frontier: App-Shell und Terrain-Follow-up

Arbeitsbeginn 17.10.2026, Abschlussprüfung 18.10.2026 · [H4R-60](https://linear.app/h4real82/issue/H4R-60), [H4R-28](https://linear.app/h4real82/issue/H4R-28), [H4R-27](https://linear.app/h4real82/issue/H4R-27).

Der normale **Restart-Build startet jetzt das Menü**, von dort öffnet Solo die echte lokale Valentine-Szene. Der ausdrücklich verlinkte [Stitch-Screen](https://stitch.withgoogle.com/projects/13198547175565752607?node-id=3685448016174192a49f29d4d05186f2) bestimmt die Anordnung: kompakter Markenheader, Directory links und drei Moduskarten daneben. Keine zusätzliche Renderer-Instanz für Menü oder Unterseiten.

Linear-Abschluss frisch bestätigt: **H4R-60 Done** für diese lokale Shell-Abnahme; **H4R-27/28 In Progress** für vollständige Map/Materialien. Native Belege: https://linear.app/h4real82/document/frontier-konkrete-stitch-app-shell-und-lokale-build-abnahme-0ca48d5157c3 .

## Umsetzung und Grenzen

- Bestehende DOM-Shell und AppSessionController weiterverwendet. Directory und Moduswahl teilen das Ledger-Layout; „Spielen“ fokussiert die Solo-Aktion und bringt sie auch mobil ins Bild. Settings, Anleitung, Aktivitätenübersicht, Projektstand, Fehler/Retry und Systemmenü bleiben bedienbar.
- Normale Produktion: Menü bei `/`. DEV: rohe Quellszene bei `/`, Inspector bei `/?view=inspector`, dieselbe Shell bei `/?view=app-concept`. Produktions-Build veröffentlicht weder `__rdoPreview` noch `__rdoAppConcept`; produktives HUD enthält keine Quellinventur/Debugkoordinaten.
- Echte Zustände: nur Solo verfügbar; private Session und Discord-Session ausdrücklich geplant. Keine Stitch-Demowerte für Level, Ping, Spielerzahl, Tickrate, Authentifizierung, Voice, Kopfgeld oder Spawnorte.
- Farben zentral: Holz `#141210`, Rot `#A61C1C`, Messing `#C69239`, Pergament `#E5DEC9`. Rye, Playfair Display und Crimson Text lokal mit OFL-Lizenzen. Verfügbare Originalillustrationen aus demselben Stitch-Projekt, Hash-/Quellbelege im lokalen `frontier-ui/provenance.json`.
- **Bildtreue begrenzt:** alter Saloon-Hintergrund und alter Logo-Link im Stitch-HTML liefern HTTP403. Kein Umgehen; verfügbare Projektillustrationen und CSS-Holz statt dieses Hintergrundbilds. Originalhintergrund bleibt optional `[FLAG: Data Missing]`, keine Behauptung einer pixelgenauen Kopie.
- Eng begrenzte lokale Runtime-Middleware unterstützt DEV und `vite preview`: freigegebene Szenen, UI-Dateien und zwei JSON-Endpunkte. Fehlende Dateien liefern404, ungültige Pfade400; keine allgemeine Raw-/Dateisystemfreigabe. GLBs und Texturen bleiben lokal ignoriert.

## Issue-Matrix dieses Schritts

| Issue / Asset | Location / Tile | Known Source / Asset-Name | Priority | Implementierungsschritt |
| --- | --- | --- | --- | --- |
| Drei fehlende Terrain-Meshes | Original-YMAP Entities48/35/26, keine erfundenen Tilekoordinaten | `l_09__hd_0_-4_-1.ydr`, `l_09__hd_0_-2_-4.ydr`, `l_09__hd_0_-1_-3.ydr`; OpenIV `levels_5.rpf/levels/rdr3/terrain/jklm_07_10/l_09_.rpf` | P1 | Originale erhalten, hashen, bestehende Pipeline, Original-TRS, Materialabhängigkeiten prüfen; integriert. |
| Menü nur über DEV-Sonderpfad / bisherige abweichende Anordnung | Normaler Build-Einstieg | Benutzer-Stitch-Screen `3685448016174192a49f29d4d05186f2` | P1 | Produktiven Menüstart, Ledger-Header/Nav/Karten und echten Solo-Lebenszyklus umgesetzt. |
| Produktions-HUD zeigte Quellen-/Debugtext | Solo-Welt | Eigene Hud.ts-/ValentineRuntime.ts-Quellen | P2 | DEV-Grenze, schlichter Spielerstatus, kein wiederholtes Live-Region-Announcement bei unverändertem Text. |
| Spielen mobil ohne sichtbaren Effekt | Directory bei390px /150% Text | Gezielter Abschlussreview | P3 | RED reproduziert; Solo-Fokus/Scroll über vorhandenen zentralen Renderpfad; GREEN. |
| Originaler Saloon-Hintergrund nicht abrufbar | Menü-Dekoration | Alter Stitch-Bildlink HTTP403, `[FLAG: Data Missing]` | P3 | Dunkles Holz und vorhandene Projektkunst; optionaler Originalexport mit genauem Ziel in Benutzerliste. |

Die Benutzerbeobachtung „blauer Hintergrund“ ist erhalten. Welcher damalige Einstieg/Build diese Ansicht zeigte, ließ sich nicht eindeutig feststellen; deshalb keine bestätigte Einzelursache behaupten. Im jetzt geprüften normalen Restart-Build ist der Einstieg nachweislich das dunkle Menü.

## Frische Prüfung

| Prüfung | Ergebnis / Umfang |
| --- | --- |
| Client Vitest | 86/86,21 Dateien; inklusive Produktions-HUD und unveränderter Statusankündigung. |
| Pipeline pytest | 145/145; keine Parseränderung dieses Follow-ups. |
| Layout RED → GREEN | Vorher0 statt3 Karten direkt im Directory. Danach Header/Nav/3 Karten,1440px,1024/390px bei150% Text, keine horizontale Menü-Überbreite, aktive Buttons mindestens44px hoch. |
| Mobiler Fokus RED → GREEN | „Spielen“ fokussierte zuvor erneut die Navigation; danach Solo-Start sichtbar und fokussiert bei1024/390px,150%. |
| Build-Frontend | Zwei Browserfälle erfolgreich; drei echte Produktions-Start/Leave-Zyklen, jeweils1 Canvas im Spiel/0 danach, keine DEV-APIs, keine unerwarteten Fehler. |
| Voller App-Lebenszyklus | Zehn Zyklen nach Ledger-Umbau, inklusive verspätetem Start nach Abbruch, neuer Session und503/Retry. POI-Fokus/Enter/Escape, Input-/Wheel-Capture, effektive DPR-Einstellung2→1, Persistenz und mobil geprüft. |
| Guard-Regression | Zwölf Fälle einschließlich consumed/detached/editable/IME-Eingaben, unbekanntem Menü und Frame-Fehlererholung. |
| Lokale Build-Assetpfade | Sieben HTTP-Prüfungen: Manifest150/MIME, CSS, WOFF2-Signatur, PNG,404 und ungültige/ausbrechende Pfade. |
| Pflicht-Build | `npx pnpm -r build` in Main und Restart erfolgreich. Bestehende Vite-CJS-/Bundlegrößenwarnungen bleiben. |
| Aktive Listener | Importgraph28 Module,11 direkte und17 delegierte Registrierungen; alte Main-Menü-/Welt-/Minimapmodule nicht erreichbar. |
| Abschlussreview | Unabhängige statische Prüfung und Bildsichtung: keine neuen P1/P2-Befunde; P3-Fokuspunkt behoben. Eigener Reviewer-Build konnte wegen Kontingentende nicht mehr laufen; die oben genannten Builds führte die Hauptinstanz aus. |

Die zehn Zyklen liefen nach dem Ledger-Umbau; die anschließende einzeilige Fokuskorrektur wurde durch gezielten RED/GREEN-Test, frische Clienttests, Build, drei Produktionszyklen und Guard-Regression geprüft. Kein weiterer Wiederholungslauf aller zehn Zyklen ohne neuen Lebenszyklusbefund.

Kompakte maschinenlesbare Belege: [Prüfmanifest](evidence/frontier-shell-2026-10-17.json). Große Rohberichte/PNG-Dateien verbleiben lokal im ignorierten Runtime-Bestand. Erwartete absichtlich injizierte503-/HUD-Ausnahmen werden getrennt von unerwarteten Fehlern protokolliert.

## Terrain und nächster Sprint

[Batch08](../Valentine-Terrain-Batch08-2026-10-17.md) ist vollständig übernommen:150 Platzierungen/25 Terrain-Tiles, vorherige147 Platzierungen/143 Assetdateien unverändert,20 vollständige Materialpläne. Drei lokale Laufabschnitte beidseitig mit Kollision, sechs Bilder gesichtet. 111 zusätzliche Mesh-Bodentreffer; identisches Gesamtraster1009/1657 Treffer und648 fehlend. 126 Grenzkanten beidseitig gesperrt, keine geladenen Gebäude-Bounds außerhalb.

1. **Blockout/Cleanup:** Original-Transforms und freigegebene Benutzerkontur erhalten; offene39 Quell-Bounds priorisieren. Wald bleibt unzugänglich/dekorativ. Keine Ersatzgrundplatte oder geratenen Häuser.
2. **Asset Acquisition/Export:** aus30 bereits belegten l_09-Namen anhand des aktuellen Bodenrasters einen nächsten kleinen Batch bestimmen; neun andere Sektornamen weiterhin `[FLAG: Data Missing]`. Erst danach genauer Exportauftrag mit Archiv/Methode/absoluten Zielen, aktuell keine Pflichtlieferung.
3. **Placement & Alignment:** durch vorhandene Pipeline mit erhaltenen Originalen, Hashes, Achsenbasis `[gameX,elevation,-gameY]` und Einheitsskala integrieren; vorherige Platzierungen/Assetbytes vergleichen.
4. **Collision/Layering Validation:** pro neuem Tile echte Mesh-Boden-/Laufproben, Materialnähte, Verdeckung und gleichen Rastertest prüfen; vollständige Route und Serverphysik gesondert abnehmen.
5. **App:** H4R-61ff für reale Identität/Lobby/Netzwerk fortführen; noch keine Onlinefähigkeit behaupten. Hauszugänge H4R-47, Minigames und Persistenz bleiben eigene Implementierungen.
6. **Medien:** [Providerentscheidung](Media-Provider-Update-2026-10-17.md) umsetzen: sichtbaren YouTube-Player tatsächlich testen; keine Spotify-Spielintegration und keinen unbelegten Discord-Go-Live-Import bauen.

## Öffnen und reproduzieren

Aktiv: `C:/Users/h4rea/.codex/worktrees/rdo-restart-foundation/RDO-RPG`, Branch `codex/rdo-restart-foundation`. Main `D:/Projects/RDO-RPG` enthält die aktualisierten Dokumente und Rohquellen; die Restart-Runtime wurde nicht in Main integriert.

Laufende [Build-Vorschau](http://127.0.0.1:4180/), alternativ [DEV-App](http://127.0.0.1:4178/?view=app-concept). Nach Serverende aus dem Restart:

```powershell
npx pnpm -r build
npx pnpm --filter @rdo-rpg/client exec vite preview --host 127.0.0.1 --port 4180 --strictPort
# In einem zweiten Terminal, DEV für Quell-/Inspectorproben:
npx pnpm --filter @rdo-rpg/client exec vite --host 127.0.0.1 --port 4178 --strictPort
```

Browserläufe seriell; keine Builds/TS-Edits während einer Vite-Probe:

```powershell
node scripts/e2e-frontier-layout.mjs http://127.0.0.1:4178 focus-green
node scripts/e2e-frontier-shell.mjs http://127.0.0.1:4178 http://127.0.0.1:4180 final
node scripts/e2e-app-concept.mjs http://127.0.0.1:4178
node scripts/e2e-input-guards.mjs http://127.0.0.1:4178 final
npx pnpm -r build
```

Keine Veröffentlichung, kein Upload, Commit/Push, Live-Migration, Auth-/Portaländerung oder Medienwiedergabe wurde ausgeführt. Menüabnahme ist keine Abnahme der vollständigen Map, Touch-Weltsteuerung, Serverphysik oder Multiplayeraktivitäten. [Genaue aktuelle Zuarbeit](../Valentine-Benoetigte-Zuarbeit-2026-10-17.md).

