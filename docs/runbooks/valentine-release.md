# RDO-45 · Valentine-Release

## Ausgangsstand und Übernahmen

- Der Kandidat auf `codex/rdo-45-consolidation` baut auf `8f28aace39489badac67cf7924d8b0549edb8c4d` auf. `backup/pre-rdo45-consolidation` sichert den ursprünglichen Arbeitsbaum inklusive aller 1.417 nicht ignorierten ungetrackten Einträge. Sein Elterncommit sichert den damaligen Index. Die Sicherung ist lokal und enthält auch Arbeitsmaterial.
- Zuerst wurden die zusammengehörigen Client-/Server-Module, Spiel- und Asset-Register, Konfigurationsvorlagen und die SQL-Migrationen für Sessionprofile und Reittier-Weltzustand übernommen. Der RDO-8-Katalog von `87d5ddf9` steckt bereits im lokalen Snapshot. Die abweichenden Teile betreffen Anleitung, Startauswahl und Rennintegration.
- RDO-30 bleibt durch `3a45b9ac` und `8f28aace` erhalten. Darauf folgen der Routenport aus `22c4b2ae`, Inspektor aus `3bf640b2` und Geometrie-/Pin-Batching aus `503b1eb7`. Die Konfliktauflösung kombiniert Dachsilhouetten, sechs Bäume und Radar-/Partikeleffekte mit dem instanzierten Gelände, den Layer-Filtern und dem gekoppelten Routing.
- RDO-26 bringt Generator, Audit, Manifest und Runtime-Varianten aus `3c2313f1`. RDO-27 aus `56b78823` ergänzt die Reconnect-Prüfungen zur bereits vorhandenen Varianten-API. RDO-28 ist über die lokale Matrix und den Generierungsendpunkt aufgenommen. Matrix-Implementierung und Matrix-Test stammen aus dem Inhalt von `e7674757`. Die lokale Generierung prüft für Mutationen die Origin und bleibt im Produktionsmodus gesperrt.
- Der Abgleich mit `origin/main` bei `28e61932` ergab am Ausgangsstand 79 lokale und 13 Remote-Commits. Die Gegenseite enthält Doku und Handoff, eigene Texturvarianten, Chaos, Karten-/Kinospiel, Golf/Kart und eine ältere native Auth-Linie. Der Merge-Probelauf meldete Konflikte in Auth, alten SQL-Migrationen, WorldRoom, Client-Runtime und Minigames. Für diese Release-Kandidatur gilt der dokumentierte Restart-Pfad mit den neueren Account-/Profildaten. Die 13 Commits bleiben über `origin/main` erreichbar. Der Zielbranch ist deshalb noch keine Fast-Forward-Vorlage für `main`.

## Dateitriage

| Bestand | Entscheidung |
| --- | --- |
| App- und Paketquellen, aufgerufene SQL-Dateien, POIs, aktuelle Asset- und Figurenkonfiguration | Versioniert im Kandidaten. |
| Runtime-Weltmanifest | Identische Bytes aus dem lokalen geprüften Szenenstand. Der ursprüngliche Junction-Pfad verwies auf den Valentine-Szenenordner im lokalen Hauptcheckout. |
| Modellvarianten, Modellauswahl-Vorschaubilder, Editor-Lampenfamilie | Versionierte Runtime-Eingaben. |
| Große Szenen- und Figurendateien für den Pilot | Lokales Übergabearchiv mit einzeln versionierten Dateihashes. |
| Build-Outputs, Logs, Aufnahmeordner und lokale DB-Daten | Git-ignoriert und außerhalb des Quellstandes. |
| Übrige AG-Exporte und Entwürfe, temporäre Doku/Screenshots, Rohdateien und experimentelle Werkzeuge | Im lokalen Sicherungsstand oder im ursprünglichen Checkout erhalten. Sie gehören nicht zum Zielcheckout. |

## Prüfen und starten

Voraussetzungen sind Node 24, pnpm 9.1.0 und für die Containerprüfung ein Docker-Daemon. Alle Befehle laufen vom Repo-Root.

```sh
pnpm install --frozen-lockfile
node scripts/verify-valentine-release.mjs
npx pnpm -r build
pnpm --filter @rdo-rpg/client test
pnpm --filter @rdo-rpg/server test
docker build -f infra/Dockerfile.server -t rdo45-server:local .
docker run --rm -p 127.0.0.1:2567:2567 -e DATABASE_URL=memory rdo45-server:local
```

Beide Images prüfen `infra/valentine-runtime.sha256`. Der Server lauscht nach der DB-Initialisierung. `GET /health` und `GET /api/session-profiles/default/singleplayer` prüfen Listener und Manifest-Revision. Die IPv4-Bindung im Docker-Beispiel begrenzt den veröffentlichten Port auf den lokalen Rechner. Für persistente Tests PGlite mit separatem Datenverzeichnis verwenden.

Für den Browserpilot das lokale Übergabearchiv `D:/Projects/RDO-RPG-Archive/rdo45-valentine-pilot-runtime-v1.tar` in den frischen Checkout entpacken und danach `node scripts/verify-valentine-release.mjs --pilot` ausführen. Die Datei enthält ausschließlich den `data/runtime/`-Teil des lokalen Pilotpakets. Git liefert das Server-/Weltmanifest und die POIs unabhängig davon. Die Archiv-SHA-256 lautet `6c5e253a458f25c8a8ad16093747badae3a5e40d51d384da6c9b5e8b1f207ba9`. Das Archiv ist für lokale Prüfung vorgesehen.

Client-Preview über `pnpm --filter @rdo-rpg/client preview --host 127.0.0.1 --port 3000 --strictPort` starten. Browser auf `http://127.0.0.1:3000/` öffnen. `node scripts/e2e-valentine-session-join.mjs http://127.0.0.1:3000 solo-smoke` prüft Station und Hauptstraße über den normalen Menüeinstieg im Entwicklungsserver oder mit einem separaten Diagnosebuild (`VITE_RDO_SESSION_EVIDENCE=1`). Die normale Produktionsvorschau separat auf erfolgreichen Solo-Start prüfen. Den vollständigen Pilotkorridor Bahnhof → Hauptstraße → Smithfield’s → Kirche auf demselben lokalen Stand abnehmen.

Für einen Rücklauf auf einen geprüften älteren SHA dessen Images und eigenes Datenverzeichnis starten. Ein laufendes PGlite-Datenverzeichnis vor Migrationen separat sichern und bei Rücklauf den zur Zielversion gehörenden Stand laden.
