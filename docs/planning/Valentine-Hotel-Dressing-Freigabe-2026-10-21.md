# Valentine – Freigabe Hotel-Multi-Floor & Environment Dressing (21.10.2026)

## Zusammenfassung

Vom Benutzer am 21.10.2026 freigegebener Ausbaustand für die Valentine 2.5D-Map (H4R-27, H4R-47, H4R-93):

### 1. Valentine Hotel (Multi-Floor-Ausbau)
- **Erdgeschoss & Lobby (`data/reference/valentine/buildings/hotel/floors/ground.json`):**
  - 3-seitige Veranda-Zugänge (Höhensprung von Straße $Y=116.40$ auf Veranda $Y=117.10$).
  - Front-Doppeltür ($Z=-776.93$, Breite $2.30\,\text{m}$).
  - Rezeptionstresen (`reception-desk`), Schlüsselregal (`key-rack`), Rezeptionist-NPC (`hotelier-clerk-npc`).
  - Lounge-Bereich mit Orientteppich (`lounge-rug`) und Holztisch (`lounge-table`).
  - Erstes Gästezimmer im Erdgeschoss (`downstairs-bed`).
- **Obergeschoss & Zimmer (`data/reference/valentine/buildings/hotel/floors/upper.json`):**
  - Ebene $Y=120.60$ (ausgerichtet an verifizierter Ebene des Außenmodells `val_hotel_ext.glb`).
  - Deluxe-Zimmer mit großem Bett (`deluxe-bed`) und Kleiderschrank (`deluxe-wardrobe`).
  - Badestube mit Zink-Badewanne (`bathtub`).
  - Flurläufer (`upper-hall-rug`) entlang der Zimmerreihe.
- **Katalog & Tests:**
  - `data/reference/valentine/buildings/hotel/building.json` auf `coverage: "built-pilot"` gesetzt.
  - `data/reference/valentine/buildings/registry.json` auf 3 spielbare Gebäude aktualisiert (`bank`, `hotel`, `smithfields-saloon`).
  - `BuildingRegistry.test.ts` um Hotel-Multi-Floor-Tests erweitert und grün (3/3 bestanden).

### 2. Landmarken & Straßen-Dressing (`models/authored/valentine-dressing.glb`)
- **Bahnhof (`val_01_trainstn_ext`) & Kirche (`val_05_church_ext`):**
  - Beide Original-Landmarken mit belegten Rockstar-Quelltransformationen (TRS) im Weltmanifest verknüpft.
- **Prozedurales Umgebungs-Dressing:**
  - **20 Straßenlaternen (`streetlamp`):** Entlang der Hauptverkehrsachse mit Holzmasten, Eisenarmen und warmem Licht.
  - **20 Telegraphenmasten (`telegraph-pole`):** Mit Isolatoren und Doppel-Querbalken.
  - **13 Holzfässer (`barrel`):** An den Hausecken von Hotel, Saloon, Bank, Sheriff und Ställen.
  - **102 Hintergrundbäume (`forestGroves`):** Dreistufige Nadelbäume als Kulisse an den Hängen (Northern, Western, Eastern Forest).
- **Referenzstatus:**
  - `environment-dressing.json` von `planned-not-runtime-connected` auf `runtime-connected-rendered` überführt.

### 3. Technische Validierung
- Vitest Client-Suite: Bestanden.
- Workspace-Build (`npx pnpm -r build`): Erfolgreich (0 Fehler).

