import * as fs from 'node:fs';

const key = fs.readFileSync('.linear_key', 'utf8').trim();
const teamId = 'f9659a6c-df94-4fae-adc3-c204a68545e8';
const projectId = 'ee455f7e-d0ae-4fb7-861d-f2579cf6a372';
const milestoneId = 'dac1a00d-f6b5-44e4-980a-2ac97e12e36a'; // S7

const issueInput = {
  teamId,
  projectId,
  projectMilestoneId: milestoneId,
  title: 'Sheriff Office: 2 Haftzellen, weibliche Gefangene (3D-Modelle), Zellentüren & Gitter-Interaktionen',
  description: `### 🔒 Sheriff Office: 2 Haftzellen mit Gefangenen-NPCs, Zellentüren & Gitter-Interaktionen

#### 1. Zielsetzung & Umfang
Kuratierung der beiden Arrestzellen im Valentine Sheriff's Office (\`val-03-jail-ext\`):
- **Zwei geschlossene Haftzellen**:
  - Gitterstäbe mit verriegelten Eisentüren (\`cell-bars\`) und stabiler Kollision.
  - Linke Zelle (Nord): Belegt mit \`anime girl 3d model (1).glb\` (\`prisoner_anime_girl.glb\`).
  - Rechte Zelle (Süd): Belegt mit \`female character 3d model (2).glb\` (\`prisoner_female_character.glb\`).
- **Verhaltens- & Animationszyklus**:
  - Blickrichtung beider Gefangener nach Westen zum Sheriff-Schreibtisch.
  - Feste Zellengrenzen (kein Verlassen der Zelle möglich).
  - Zustände:
    - *Sitzen/Knien* auf der Holzpritsche mit subtiler Atembewegung.
    - *Stehen am Gitter*: Periodisches Aufstehen, Herantreten an die Gitterstäbe und Blickkontakt/Flirten mit dem Spieler oder Sheriff.
- **Rollenspiel-Interaktionen am Gitter (\`[F] Ansprechen\`)**:
  - **Ablenkungs- & Flirt-Dialog**: Schmeichelhafte Worte am Gitter, um den Sheriff abzulenken.
  - **Heimlicher Zellenbesuch (Zensurblende)**: Zensur-Mosaik-Effekt (\`ScreenEffects.applyCensorshipPixelEffect\`), der Spieler schlüpft kurz in die Zelle; vollständige Regeneration von Vitalität & Ausdauer.
  - **Kaution hinterlegen (Bailout)**: Bezahlung der Kaution (25 Coins) bei Sheriff Curtis Malloy zur vorzeitigen Entlassung der Gefangenen.
  - **Ausbruchshilfe & Schmuggel**: Übergabe einer Dietrich-Feile gegen einen Geheimtipp (Versteck in Valentine).`
};

async function run() {
  const query = 'mutation CreateIssue($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id identifier title url } } }';
  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': key },
    body: JSON.stringify({ query, variables: { input: issueInput } })
  });
  const data = await res.json();
  if (data.errors) console.error(JSON.stringify(data.errors));
  else console.log('Created issue:', data.data?.issueCreate?.issue?.identifier, data.data?.issueCreate?.issue?.title, data.data?.issueCreate?.issue?.url);
}

run();

