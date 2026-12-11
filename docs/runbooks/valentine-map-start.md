# Lokale Valentine-Kartenfassung starten

Im Hauptprojekt D:/Projects/RDO-RPG die Datei
Start-Valentine-Karte.cmd doppelt anklicken. Der bisherige Starter
Start-Valentine-Karte-2026-10-24.cmd startet ebenfalls die neue Fassung. Sie startet einen lokalen
Webserver und Ã¶ffnet die Karte im Browser. Das Terminalfenster offen lassen;
SchlieÃŸen beendet den Server. BenÃ¶tigt Node.js und den lokal erzeugten Snapshot
unter data/runtime/valentine/map-preview-2026-10-28. Die groÃŸen Modelle/Texturen
werden absichtlich nicht nach GitHub Ã¼bertragen.

Die CMD startet den eigenstÃ¤ndigen Kartenbuild aus dem Restart-Arbeitsbranch.
Sie ersetzt keinen Main-Quellbranch und benÃ¶tigt keine zusÃ¤tzliche Installation.
Ein neuer Clone enthÃ¤lt keinen fertigen Asset-Snapshot. Nach lokalem Assetaufbau:

    npx pnpm -r build
    node scripts/package-valentine-map.mjs D:/Projects/RDO-RPG

Aktuelle Fassung: valentine-geometry-repair-2026-10-28. ZusammenhÃ¤ngendes eigenes
Terrain, neutraleres Tageslicht, zusÃ¤tzliche Vegetation, Stall-/Campdetails und
breitere ZugÃ¤nge. Originalimporte bleiben erhalten. Aktuelle PrÃ¼fergebnisse:
docs/planning/Valentine-Level-Design-2026-10-27.md, H4R-27/28/29/47.

Fassung28.10.: Vier kartengestützte Ergänzungsgebäude, Original-Auktionshoftor,
geglättete Straßenprofile, Terrainshader und weniger unnötige Bodendreiecke.
Prüfbericht: docs/planning/Valentine-Geometrie-Gesamtabgleich-2026-10-27.md.
