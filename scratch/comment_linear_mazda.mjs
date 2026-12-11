import * as fs from 'node:fs';

const key = fs.readFileSync('.linear_key', 'utf8').trim();

async function main() {
  const query = `
    mutation AddComment($issueId: String!, $body: String!) {
      commentCreate(input: { issueId: $issueId, body: $body }) {
        success
        comment {
          id
          url
        }
      }
    }
  `;

  // First get the issue id for H4R-136
  const getIssueQuery = `
    query GetIssue {
      issue(id: "H4R-136") {
        id
        identifier
        title
      }
    }
  `;

  const issueRes = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: key },
    body: JSON.stringify({ query: getIssueQuery })
  });
  const issueJson = await issueRes.json();
  const issueId = issueJson.data?.issue?.id;
  console.log('Found issue ID:', issueId);

  const commentBody = `### 🏎️ 3D-Modell & 4K-Texturierung abgeschlossen: Mazda 323F BG (1990)

- **Modell-Verifikation**:
  - Exakte Karosserieform des Mazda 323F BG (5-türiges Kompakt-Fließheck mit integriertem Heckspoiler).
  - Geöffnete, hochgeklappte Pop-up-Scheinwerfer mit Glasreflektoren und schwarzen Gehäusen.
  - Deutsche Version (**Linkslenker / LHD**): Lenkrad und Cockpit-Armaturenbrett strikt auf der linken Seite.
  - Vollständiger begehbarer Innenraum mit Sitzen, Mittelkonsole und Kassetten-Autoradio.
- **4K-Texturierung**:
  - Matt verblichener, kreidiger roter Lack mit Klarlack-Patina (Sonnenbleiche/Oxidation auf Haube & Dach).
  - Rostflecken an Radkästen, mattschwarze Stoßfänger und Seitenschutzleisten.
  - Rotes Heckleuchtenband und transparente Scheiben.
- **Runtime-Asset-Bereitstellung**:
  - \`data/runtime/tripo/vehicles/mazda_323_faded_red.glb\` (14.37 MB)
  - \`data/runtime/valentine/verified-scene/vehicles/mazda_323_faded_red.glb\`
  - \`apps/client/public/assets/vehicles/mazda_323_faded_red.glb\`
- **Qualitätssicherung & Build**:
  - \`MazdaVehicleDialog.test.ts\`: 5/5 Vitest-Tests bestanden.
  - \`VenueActivities.test.ts\`: 19/19 Vitest-Tests bestanden.
  - \`npx pnpm -r build\`: Vollständig grün abgeschlossen.`;

  const commentRes = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: key },
    body: JSON.stringify({ query, variables: { issueId, body: commentBody } })
  });
  const commentJson = await commentRes.json();
  console.log('Comment created:', JSON.stringify(commentJson, null, 2));
}

main().catch(console.error);

