import * as fs from 'node:fs';

const key = fs.readFileSync('.linear_key', 'utf8').trim();
const ISSUE_ID = 'e0516f57-989d-4d5b-a769-b4c68f5468b9'; // H4R-134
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

const commentBody = `### 🍺 Fertigstellung & Abnahme-Nachweis H4R-134

**Issue:** H4R-134: Saloon Bars: Einschenk- & Trink-Animationen, 3D-Getränkeflaschen, Gläser & Wettsaufen-Upgrade  
**Status:** **Done**  
**Meilenstein:** S7 – NPC-Rollen, Stadtleben & Dialoge  

#### 1. Erfüllte Anforderungen & Deliverables
- [x] **15 maßgeschneiderte 3D-Assets mit Tripo Studio generiert & optimiert**:
  - **11 Flaschen / Behälter**:
    - \`bottle_jack_daniels.glb\` (72.086 Tris, 2.71 MB)
    - \`bottle_jim_beam.glb\` (71.074 Tris, 2.89 MB)
    - \`bottle_luebzer.glb\` (73.508 Tris, 2.96 MB)
    - \`bottle_wikueler.glb\` (71.934 Tris, 2.63 MB)
    - \`bottle_heineken.glb\` (69.882 Tris, 2.97 MB)
    - \`bottle_paulaner.glb\` (71.938 Tris, 2.87 MB)
    - \`bottle_jaegermeister.glb\` (72.990 Tris, 3.03 MB)
    - \`bottle_schnaps.glb\` (68.846 Tris, 2.79 MB)
    - \`bottle_mezcal.glb\` (72.138 Tris, 3.41 MB)
    - \`bottle_absinth.glb\` (72.642 Tris, 2.97 MB)
    - \`canister_bleach.glb\` (72.702 Tris, 3.73 MB)
  - **4 Gläser & Bar-Requisiten**:
    - \`glass_whiskey_tumbler.glb\` (71.884 Tris, 2.83 MB)
    - \`glass_shot_kurze.glb\` (69.274 Tris, 2.48 MB)
    - \`glass_absinth_flame.glb\` (69.438 Tris, 2.88 MB)
    - \`bartender_safety_gear.glb\` (70.391 Tris, 2.87 MB)
  - **15 UI-Thumbnails**: Freigestellte Icons unter \`apps/client/public/assets/drinks/*.png\`.
- [x] **Cinematische Einschenk- & Trink-Animationen (\`BarAnimationController.ts\`)**:
  - **Bier**: Kapselheber-Plopp, Flasche über die Theke geschoben, Cowboy trinkt direkt aus der Flasche.
  - **Whiskey**: Tumbler mit Eiswürfeln, 45°-Bourbon-Strahl, rauchiger Schluck mit klackendem Absetzen.
  - **Schnaps/Shots**: Stamperl auf Theke geknallt, rascher Guss, \"Ex und hopp\".
  - **Absinth**: Smaragdgrünes Einschenken, mit Zündholz entflammt (*FWOOSH!*), ausgepustet & getrunken.
  - **Bleichmittel (Gefahrgut)**: Barkeeper zieht Schutzbrille und säurefeste Gummihandschuhe an, gießt vorsichtig die dampfende Lauge ein, Cowboy trinkt mit toxischem Flash & Hustenanfall.
- [x] **SaloonBar Menü-Integration (\`SaloonBar.ts\`)**:
  - Flaschen- und Glas-Thumbnails auf jeder Getränkekarte.
  - Bei Kauf automatischer Start der 2-stufigen Einschenk- & Trink-Animation mit Skip-Funktion und ScreenEffects.
- [x] **Wettsaufen Minigame Upgrade (\`wettsaufen/definition.ts\`)**:
  - Dynamische Promilleanzeige: \`intox * 0.035\` (0,00 ‰ bis 3,50 ‰).
  - Physisches Avatar-Torkeln: Graduelle Rotation und Translation der Outlaw-Karten bei zunehmendem Rausch.
  - Thekengedeck-Präsentation: Flasche & Glas der Runde mittig auf dem Thekenholz dargestellt.
  - Fehlgriff-Simulation: Bei Misses oder Fumbles stoßen taumelnde Outlaws Gläser um oder verschütten Schnaps.

#### 2. Test- & Build-Nachweise
- \`pnpm --filter @rdo-rpg/client test\`: **122 Testdateien, 644 Tests bestanden (100%)**.
- \`BarAnimationController.test.ts\`: **11 / 11 Tests bestanden**.
- \`SaloonBar.test.ts\`: **10 / 10 Tests bestanden**.
- \`Wettsaufen.test.ts\`: **11 / 11 Tests bestanden**.
- \`npx pnpm -r build\`: **Exit Code 0 (Alle 6 Workspace-Pakete erfolgreich kompiliert und gebündelt)**.
- **Obsidian Vault & Dokumentation**: \`ADR-0008-Saloon-Bar-Animations-And-Drinks-Catalog.md\`, \`Valentine-Vertical-Slice.md\` und \`tripo-asset-generation-catalog.md\` vollständig aktualisiert.`;

async function main() {
  console.log('Adding completion comment to H4R-134...');
  await queryLinear(`
    mutation AddComment($issueId: String!, $body: String!) {
      commentCreate(input: { issueId: $issueId, body: $body }) {
        success
      }
    }
  `, { issueId: ISSUE_ID, body: commentBody });

  console.log('Updating issue state to Done...');
  await queryLinear(`
    mutation UpdateState($id: String!, $stateId: String!) {
      issueUpdate(id: $id, input: { stateId: $stateId }) {
        success
      }
    }
  `, { id: ISSUE_ID, stateId: DONE_STATE_ID });

  console.log('Linear H4R-134 sync complete!');
}

main().catch(console.error);

