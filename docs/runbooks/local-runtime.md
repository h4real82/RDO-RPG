# Aktiven Valentine-Stand lokal prüfen

Stand 09.11.2026 · `D:/Projects/RDO-RPG` · `codex/valentine-livefeedback-access`

## Checkout und Karte

Die aktuelle Kartenprüfung verwendet den Vite-Einstieg `map-preview.html` des
aktiven Checkouts. Karte und Inspector lesen dasselbe Manifest unter
`/runtime/valentine/verified-scene/rdo_world_manifest.json`. Auf der Festplatte
liegen das Manifest und die referenzierten Modelle und Texturen in
`data/runtime/valentine/verified-scene/`. Der Ordner ist lokal und muss im
betroffenen Checkout vorhanden sein. Für Änderungen vorher die
[Editorzuständigkeit prüfen](agent-handoff.md).

```powershell
Set-Location 'D:/Projects/RDO-RPG'
git branch --show-current
Test-Path -LiteralPath 'data/runtime/valentine/verified-scene/rdo_world_manifest.json'
npx pnpm --filter @rdo-rpg/client exec vite --host 127.0.0.1 --port 4218 --strictPort
```

Öffne danach `http://127.0.0.1:4218/map-preview.html`. Für die gebaute
Vorschau zuerst den Workspace-Build abschließen und dann eine eigene Preview
starten. Die Ports sind Beispiele für getrennte lokale Testserver. Bei
belegtem Port einen freien wählen.

```powershell
npx pnpm -r build
npx pnpm --filter @rdo-rpg/client exec vite preview --host 127.0.0.1 --port 4208 --strictPort
```

Die gebaute Karte ist unter `http://127.0.0.1:4208/map-preview.html` erreichbar.
Ein parallel laufender Workspace-Build kann den DEV-Browser neu laden und eine
laufende Prüfung unterbrechen.

Beide CMD-Dateien `Start-Valentine-Karte.cmd` und
`Start-Valentine-Karte-2026-10-24.cmd` verwenden derzeit den historischen
Snapshot `data/runtime/valentine/map-preview-2026-10-27`. Seine Kennung lässt
sich bei laufendem Snapshot-Server über `/__map-version.json` prüfen.

## Runtime-Routen prüfen

[Vite-Konfiguration](../../apps/client/vite.config.ts) und
[Datei-Middleware](../../apps/client/local-runtime.ts) registrieren in DEV und
Preview dieselben expliziten lokalen Asset-Routen. Der Dateipfad wird im
jeweiligen Checkout aufgelöst.

```powershell
curl.exe -I 'http://127.0.0.1:4218/runtime/valentine/verified-scene/rdo_world_manifest.json'
```

Ein vorhandenes Manifest liefert HTTP 200 und `application/json`. Fehlende
oder nicht freigegebene Dateitypen liefern 404, Schreibmethoden 405. Die
Middleware verweigert Dateipfade und Verzeichnislinks, die aus der
zugeordneten Freigabe ausbrechen. Die Routentabelle enthält weder Rohdaten
noch das persönliche Vault.

```powershell
npx pnpm --filter @rdo-rpg/client test src/local-runtime.test.ts
```

Für Karten- und Gameplay-Abnahmen anschließend die betroffene Stelle in der
gerenderten Karte mit den vorgesehenen Eingaben prüfen und die Beobachtung in
[Linear](https://linear.app/h4real82/issue/H4R-107) festhalten.
