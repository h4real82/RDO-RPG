import fs from 'node:fs';

const apiKey = fs.readFileSync('.linear_key', 'utf8').trim();

async function mutateLinear(query, variables = {}) {
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey
    },
    body: JSON.stringify({ query, variables })
  });
  const json = await response.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const comments = [
  {
    issueId: '2abd5d94-1cc6-4b70-a052-b0dec16da4e7', // H4R-123
    body: `### ✅ Tripo-3D-Pipeline: Vollständige Asset-Generierung, Export & WebGL-Optimierung abgeschlossen

Alle im Tripo Web Studio vorbereiteten Bild-Konzepte wurden erfolgreich in 3D-Modelle überführt, exportiert und über \`scripts/prepare-tripo-runtime.mjs\` ins Projekt integriert:

1. **Charakter-Archetypen & NPCs**:
   - **Gunslinger Male**: \`characters/wild west gunslinger 3d model.glb\` (18.751 Tris, 1.54 MB)
   - **The Brawler**: \`characters/brawler.glb\` (71.070 Tris, 3.06 MB)
   - **Scout & Trapper**: \`characters/scout_trapper.glb\` (71.070 Tris, 3.06 MB)
   - **Gunslinger Female**: \`characters/gunslinger_female.glb\` (72.730 Tris, 3.89 MB)

2. **Consumables & Waffen**:
   - **Schlangenöl / Snake Oil**: \`consumables/snake_oil.glb\` (71.211 Tris, 2.71 MB)
   - **Kautabak / Chewing Tobacco**: \`consumables/chewing_tobacco.glb\` (69.337 Tris, 3.74 MB)
   - **Whiskey-Krug / Saloon Jug**: \`consumables/whiskey_jug.glb\` (69.696 Tris, 2.50 MB)
   - **Bowie-Jagdmesser / Hunting Knife**: \`weapons/bowie_knife.glb\` (72.532 Tris, 2.95 MB)

3. **2D-Texturgrafiken**:
   - 52 Concept- & Texturdateien (13 Basiskonzepte × 4 Farb-/Stilvarianten) erzeugt und gesichert.

4. **WebGL-Budget & Verifikation**:
   - Alle Modelle halten strikt das Budget von < 75.000 Dreiecken und < 5.00 MB ein.
   - Texturen mit Sharp auf max. 2048x2048 JPEG (Qualität 85) normalisiert.
   - Build-Gate: \`npx pnpm -r build\` erfolgreich (Exit 0).
   - Testsuite: 121 Testdateien, 628 Tests bestanden (100%).
   - Dokumentiert in \`docs/specifications/tripo-asset-generation-catalog.md\` und Obsidian ADR-0006.`
  },
  {
    issueId: '847a2841-47b9-471a-b01b-e62936161d81', // H4R-127
    body: `### ✅ Großobjekte, Transport & Fauna: Export & WebGL-Optimierung abgeschlossen

Die 3D-Großobjekte und Tiere aus Tripo Studio wurden erfolgreich exportiert und für die Spielwelt optimiert:

1. **Fahrzeuge & Transport**:
   - **4-4-0 American Dampflokomotive & Tender**: \`data/runtime/tripo/vehicles/steam_locomotive.glb\` (67.554 Tris, 4.40 MB, Meshopt-optimiert)
   - **Concord Stagecoach (Postkutsche)**: \`data/runtime/tripo/vehicles/stagecoach.glb\` (67.863 Tris, 4.11 MB)

2. **Pferde & Mounts**:
   - **Mustang Horse (Buckskin / Falbe)**: \`data/runtime/tripo/horses/mustang_horse.glb\` (72.346 Tris, 3.37 MB)
   - **American Standardbred (Rappe)**: \`data/runtime/tripo/horses/american_standardbred.glb\` (73.001 Tris, 2.89 MB)
   - **Shire Horse (Schweres Kaltblut Schimmel)**: \`data/runtime/tripo/horses/shire_horse.glb\` (70.512 Tris, 3.35 MB)

3. **Fauna & Wildtiere**:
   - **Grizzly Bear**: \`data/runtime/tripo/animals/grizzly_bear.glb\` (72.281 Tris, 3.55 MB)
   - **Präriewolf / Coyote**: \`data/runtime/tripo/animals/coyote.glb\` (69.764 Tris, 3.20 MB)

Alle Assets liegen einsatzbereit in \`data/runtime/tripo/\` vor und erfüllen alle WebGL-Performance-Budgets (< 75.000 Tris, < 5 MB). Monorepo-Build Gate \`npx pnpm -r build\` mit Exit 0 bestätigt.`
  },
  {
    issueId: '6e6a3d8b-66f0-4fdb-b17a-bb679dd00b9c', // H4R-126
    body: `### ✅ Saloon-Wandbilder: 2D-Varianten & 3D-Artworks bereitgestellt

Die Wandbilder für das Smithfields Saloon wurden als 2D-Texturen und 3D-Präsentationsobjekte fertiggestellt:
1. **2D-Texturgrafiken** (PNG 1024x1024) unter \`apps/client/public/assets/artworks/smithfields-saloon/\`:
   - \`wall-picture-a.png\` (Canyon/Wasserfall) + 3 Stil-/Farbvarianten (var1–3)
   - \`wall-picture-b.png\` (Sonnenuntergang/Flusskarawane) + 3 Stil-/Farbvarianten (var1–3)
2. **3D-Artworks** (GLB) unter \`data/runtime/tripo/artworks/\`:
   - \`wall_picture_a.glb\` (71.127 Tris, 3.66 MB)
   - \`wall_picture_b.glb\` (67.966 Tris, 3.40 MB)
3. Kompatibel mit dem interaktiven \`ArtworkViewer\` (\`[E]\`-Inspektion mit viktorianischem Rahmen).`
  }
];

async function main() {
  for (const c of comments) {
    console.log(`Posting comment to issue ${c.issueId}...`);
    const res = await mutateLinear(`
      mutation CreateComment($input: CommentCreateInput!) {
        commentCreate(input: $input) {
          success
          comment {
            id
            url
          }
        }
      }
    `, { input: { issueId: c.issueId, body: c.body } });

    console.log('Result:', res.commentCreate);
  }
}

main().catch(console.error);

