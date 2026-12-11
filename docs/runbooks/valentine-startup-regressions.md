# Valentine-Startregressionen vom 9. Dezember 2026

## Aufsteigen an der Hauptstraße

Beim ersten F nach dem Solo-Start war der Standplatz im bereits vorbereiteten Chunk `-2:-4` begehbar und kollisionsfrei. `prepareSide` verlangte trotzdem ein vollständiges 3×3-Umfeld über `isRegionReady`. Solange Nachbarchunks im Hintergrund luden, meldete das Spiel daher einen blockierten Standplatz. Ein zweiter Versuch nach Abschluss des Streamings gelang.

`ValentineRuntime.ts` prüft für den Auf- und Abstieg innerhalb desselben Chunks jetzt `isPositionReady`. Bei einem Chunkwechsel gilt weiter die Prüfung des gesamten Umfelds. Weg-, Höhen- und Kollisionsprüfung gelten in beiden Fällen.

Der isolierte Mount-Fix liegt auf `codex/valentine-mount-start`. Sein direkter Elterncommit erfasst die bereits lokal vorhandene Fassung von `ValentineRuntime.ts` als Basis für den kleinen Patch. Die übrigen uncommitteten Änderungen bleiben im verwendeten Checkout. Die Browser- und Buildprüfungen beziehen sich auf diesen lokalen Checkout mit den bereits vorhandenen Session- und Mount-Komponenten.

## Landschaftsgenerator

Die beiden Tests in `scripts/authored-landscape.test.mjs` prüften alte Geometrieannahmen. Die Sichtkante variiert seit H4R-119 lateral und in ihrer Deckkraft. Die unverzerrte UV-Koordinate zeigt, ob ein Vertex zur deckenden Mitte oder zum ausblendenden Rand gehört. Spurrinnen und Mikrorelief verändern außerdem die Höhe in der Kurve. Der Kurventest prüft jetzt die zusammenhängende Abdeckung an der Außenseite. Die Generator- und Asset-Dateien einschließlich der persistenten Landschaft aus `5e1b351e` bleiben erhalten.

## Lokale Prüfung

| Prüfung | Ergebnis |
| --- | --- |
| `npx pnpm -r build` | Erfolgreich |
| `node scripts/verify-governance-handoff.mjs` | 12 von 12 |
| `node scripts/asset-catalog-audit.mjs` | 0 GLB-Duplikatgruppen und 0 Runtime-GLBs ohne Referenz |
| `npx pnpm --filter @rdo-rpg/client test` | 1076 bestanden |
| `npx pnpm --filter @rdo-rpg/server test` | 86 bestanden, Echtzeit-Reconnect im separaten Lauf mit `RDO_REALTIME_RECONNECT=1` ebenfalls bestanden |
| `node --test scripts/authored-landscape.test.mjs scripts/gameplay-terrain.test.mjs scripts/road-endpoint-fades.test.mjs` | 17 bestanden |
| Bahnhofs-Smoke | Spawn auf erwarteter Höhe und WASD-Bewegung |
| Aufsteig-Smoke | Erster F-Druck, Reiten und Absteigen. Der erste F-Druck startet auch bei gezielt pausiertem Hintergrund-Streaming den Aufstieg. |

Die lokalen Browser-Smokes nutzen `node scripts/e2e-valentine-session-join.mjs http://127.0.0.1:4268 solo-smoke` mit dem Vite-Client auf Port 4268 und dem Sessionserver auf Port 2567. Die Fahrprüfung wartet im Spiel weiterhin auf das gestreamte Umfeld. Unter paralleler Testlast lief einmal nur das Acht-Sekunden-Zeitfenster für die anschließende Reitbewegung ab. Der isolierte Wiederholungslauf bestand vollständig.
