import * as fs from 'node:fs';

const key = fs.readFileSync('.linear_key', 'utf8').trim();
const DONE_STATE_ID = 'db62e07a-b203-4c39-b934-a47234b9ae2f';

async function queryLinear(query, variables = {}) {
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: key
    },
    body: JSON.stringify({ query, variables })
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }
  const json = await response.json();
  if (json.errors) {
    throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function run() {
  const issueData = await queryLinear(`query { issue(id: "H4R-135") { id identifier title state { id name } } }`);
  const issue = issueData.issue;
  console.log('Current issue state:', issue);

  const commentBody = `### 🔒 Fertigstellung & Abnahme-Nachweis H4R-135

**Issue:** H4R-135: Sheriff Office: 2 Haftzellen, weibliche Gefangene (3D-Modelle), Zellentüren & Gitter-Interaktionen  
**Status:** **Done**  
**Meilenstein:** S7 – NPC-Rollen, Stadtleben & Dialoge  

#### 1. Erfüllte Anforderungen & Deliverables
- [x] **3D-Modelle für Gefangene aufbereitet & WebGL-optimiert**:
  - Linke Zelle: \`anime girl 3d model (1).glb\` (optimiert zu \`anime_girl_prisoner.glb\` / Alias \`anime girl 3d model (1).glb\`, 8.6 MB, 194k Tris)
  - Rechte Zelle: \`female character 3d model (2).glb\` (optimiert zu \`female_character_prisoner.glb\` / Alias \`female character 3d model (2).glb\`, 7.0 MB, 159k Tris)
  - Abgelegt unter \`data/runtime/valentine/verified-scene/interiors/sheriff/\` und \`data/runtime/tripo/characters/\`
- [x] **Raum- & Zellen-Geometrie im Sheriff-Büro (\`val-03-jail-ext\`)**:
  - \`floors/ground.json\` mit 2 separaten Zellen: Mittelwand (\`jail-cell-divider\`), linke/rechte Gitterstäbe (\`jail-cell-bars-left\`, \`jail-cell-bars-right\`), Pritschen (\`jail-cot-left\`, \`jail-cot-right\`).
  - Feste Positionierung der beiden Frauen im Raum (Ostwand, Blickrichtung West zum Sheriff-Schreibtisch, \`yaw: -Math.PI / 2\`).
- [x] **Autonome Animations- & Verhaltenslogik (\`InteriorActors.ts\`)**:
  - Subtile Atembewegung im Sitzen/Knien.
  - Pacing-Zyklus: Periodisches Aufstehen und Herantreten an die Gitterstäbe.
  - Blickkontakt und Annäherung an das Zellengitter bei Annäherung des Spielers.
  - Kein Verlassen der Zelle möglich (fest an Zellengrenzen gebunden).
- [x] **Gitter-Interaktions-Dialoge & Gameplay (\`JailPrisonerDialog.ts\`)**:
  - Gitter-Interaktionen \`jail_prisoner_left\` (Ruby Mae) und \`jail_prisoner_right\` (Belle Starling).
  - Optionen: Plaudern & Flirten, Hintergrundgeschichten / Lore erfahren.
  - Kaution hinterlegen (Bailout) beim Sheriff für vorzeitige Freilassung.
  - Heimliche Zellenpause mit Mosaik-Zensur-Effekt (\`ScreenEffects.applyCensorshipPixelEffect\`) zur vollständigen Regeneration von Vitalität & Ausdauer.
- [x] **Qualitätssicherung & Build Gate**:
  - Unit- & Komponenten-Tests: 123 Testdateien, 648 Tests erfolgreich bestanden.
  - Vollständiger Monorepo-Build (\`npx pnpm -r build\`) mit Exit Code 0 erfolgreich abgeschlossen.`;

  // Update State to Done
  const updateRes = await queryLinear(
    `mutation UpdateIssue($id: String!, $stateId: String!) {
      issueUpdate(id: $id, input: { stateId: $stateId }) {
        success
        issue { id identifier state { name } }
      }
    }`,
    { id: issue.id, stateId: DONE_STATE_ID }
  );
  console.log('Update result:', updateRes);

  // Add completion comment
  const commentRes = await queryLinear(
    `mutation AddComment($issueId: String!, $body: String!) {
      commentCreate(input: { issueId: $issueId, body: $body }) {
        success
        comment { id }
      }
    }`,
    { issueId: issue.id, body: commentBody }
  );
  console.log('Comment result:', commentRes);
}

run().catch(console.error);

