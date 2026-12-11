const apiKey = process.env.LINEAR_API_KEY;
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const PROJECT_ID = 'ee455f7e-d0ae-4fb7-861d-f2579cf6a372';

async function queryLinear(query, variables = {}) {
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey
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

const projectUpdateBody = `### 🏆 Milestone S3: Karten- und Würfeltische – 100% ABGESCHLOSSEN

Alle 5 von 5 Issues im Meilenstein **S3 – Karten- und Würfeltische** sind vollständig implementiert, geprüft und abgenommen:

1. **H4R-72 (Done):** Autoritativer Tischkern für Karten und Würfel mit privaten Spielersichten.
2. **H4R-74 (Done):** Poker als getrennte servergeführte Texas-Hold'em-Variante mit Hand-Rankings, Side-Pots und Bot-Verhalten.
3. **H4R-88 (Done):** Coin-Spenden und Spieleinsätze mit atomaren Transfers, WalletService-Settlement und Anti-Farming.
4. **H4R-73 (Done):** Mäxchen mit vollständigem 36-Würfel-Rangsystem (21 Mäxchen, Pasche, Normalwürfe), Becher-Verdeckung, Bluff-Erkennung, Strafleben und sichtbarem Regelwerk.
5. **H4R-75 (Done):** Skat mit 3 aktiven Sitzen, 32 Karten, offiziellem Reizstufenbaum, Skat-Aufnahme/Drücken, Farb-/Grand-/Nullspielen, strikter Bedienpflicht, Spitzenzählung und Überreizungsprüfung.

**Qualitäts- und Build-Status:**
- **604 / 604 Client-Tests bestanden (113 Testdateien)**.
- **15 / 15 Server-Tests bestanden**.
- **14 / 14 World-Contracts-Tests bestanden**.
- **Monorepo Build Gate (\`npx pnpm -r build\`): EXIT Code 0 (fehlerfrei)**.
- **Projektfortschritt**: 5 Meilensteine nun vollständig auf 100% abgeschlossen: M0, UX, M1, S1, S2, S3!`;

async function main() {
  console.log('Posting Milestone S3 completion update...');
  const milestoneUpdateRes = await queryLinear(`
    mutation CreateProjectUpdate($projectId: String!, $body: String!) {
      projectUpdateCreate(input: {
        projectId: $projectId,
        body: $body,
        health: onTrack
      }) {
        success
        projectUpdate { id createdAt }
      }
    }
  `, {
    projectId: PROJECT_ID,
    body: projectUpdateBody,
  });
  console.log('Milestone S3 update result:', JSON.stringify(milestoneUpdateRes));
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});

