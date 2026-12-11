const apiKey = process.env.LINEAR_API_KEY;
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const DONE_STATE_ID = 'db62e07a-b203-4c39-b934-a47234b9ae2f';
const ISSUE_ID = 'eb839baf-f5e5-45ff-9bae-d801d3de2b2c'; // H4R-75
const PROJECT_ID = 'ee455f7e-d0ae-4fb7-861d-f2579cf6a372';
const MILESTONE_S3_ID = 'cd5bd6f0-3117-477f-a281-fc9ad0e52a4f';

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

const commentBody = `### ✅ Abnahme-Nachweis & Fertigstellung H4R-75

**Issue:** H4R-75: Skat mit festem Drei-Spieler-Regelsatz und gültigen Stichentscheidungen umsetzen
**Meilenstein:** S3 – Karten- und Würfeltische (**100% ABGESCHLOSSEN**)
**Status:** **Done**

#### 1. Erfüllte Akzeptanzkriterien
- [x] **Genau drei aktive Sitze, 32 Karten, Reizen, Skat-Aufnahme/Drücken, Farb-/Grand-/Nullspiel und vorgeschriebene Bedienpflicht spezifiziert:**
  - 3 aktive Sitze: \`Vorhand\` (Spieler), \`Mittelhand\` (Sepp), \`Hinterhand\` (Gustl) in \`SkatGame.ts\`.
  - 32 Karten nach offiziellem Skatblatt (4 Farben $\\times$ 8 Ränge) mit exakter Augenwertung (Ass 11, 10=10, König 4, Dame 3, Bube 2; Summe = 120 Augen).
  - Deterministisches Reizen (\`advanceBidding\`) anhand der offiziellen Skat-Reizstufen (\`18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40...\`).
  - Skat-Wahl: Wahl zwischen Skat-Aufnahme (12 Karten auf der Hand, genau 2 drücken mit Punkteanrechnung für den Alleinspieler) oder unberührtem Handspiel.
  - Vollständiges Spielportfolio: Farbspiele (Kreuz 12, Pik 11, Herz 10, Karo 9), Grand (24, nur Buben als Trumpf), Nullvarianten (Null 23, Null Hand 35, Null Ouvert 46, Null Ouvert Hand 59).
  - Strikte Bedienpflicht (\`Bedienpflicht\` in \`getLegalCardsToPlay\`): Bei Ausspiel von Farbe oder Trumpf muss die effektive Spielfarbe bekannt werden; nur bei Freisein darf gestochen oder abgeworfen werden. Buben zählen in Farb-/Grandspielen als vollwertige Trümpfe und nicht zu ihrer aufgedruckten Farbe.

- [x] **Auswertung inklusive Schneider/Schwarz/Spitzen/Überreizung und nachvollziehbarer Abrechnung; Regelversion vor Beginn sichtbar:**
  - Deterministische Spitzenberechnung (\`countMatadors\`): lückenlose Folge von Trümpfen mit/ohne Kreuz-Buben über alle 12 Karten des Alleinspielers (inklusive gedrücktem Skat).
  - Exakte Spielwertberechnung (\`calculateGameValue\`): \`Grundwert * (Spiel 1 + Spitzen n + Hand + Schneider + Schwarz)\`.
  - Automatische Überreizungsprüfung (\`isOverbid\`): Übersteigt das Höchstgebot den errechneten Spielwert, verliert der Alleinspieler sofort.
  - Siegbedingung: $\\ge 61$ Augen für den Alleinspieler bei normalen Spielen; 0 Stiche bei Nullspielen.
  - Sichtbares Regelwerk vor und während der Partie: Integriertes modales Regelwerk (\`valentine-skat-v1\`) mit Erklärungen zu Reizen, Buben, Augen und Abrechnung.

- [x] **Regelwerk gegen fachlich belastbare Testfälle geprüft; keine vereinfachte Pokerlogik als Skat verkaufen. Zuschauer ohne private Karten:**
  - Umfangreiche Regel-Unit-Tests in \`SkatRules.test.ts\` (18 Tests):
    - 32-Karten-Summe = 120 Augen.
    - Vollständiges 3-Spieler + 2-Skat Kartengeben.
    - Bedienpflicht-Prüfung für Trumpf- und Farbausspiel (Bube schützt nicht vor Bedienung, Bube darf bei Farbausspiel nicht als Farbe bedient werden).
    - Stichauflösung (Trumpf sticht Farbe, Bubenrangfolge Kreuz > Pik > Herz > Karo, 10 schlägt König, Null-Hierarchie).
    - Spitzenberechnung (mit 1, mit 3, ohne 2).
    - Überreizungserkennung und Nullspiel-Festwerte.
  - UI-Lifecycle-Tests in \`SkatGame.test.ts\` (4 Tests):
    - 3 Sitze gerendert, 10 Handkarten, Reizen-Aktionen, modales Regelbuch, sauberes \`dispose()\`.
  - Registrierung & Verortung:
    - \`skat\` in \`MinigameRegistry.ts\` mit Lazy Loader eingebunden.
    - \`data/reference/minigames/skat/game.json\` und \`valentine-skat-table.json\` auf \`playable\` gesetzt.
    - Authored Venue Anchor \`skat-table\` im zweiten Saloon (\`second-saloon/building.json\`).

#### 2. Test- und Build-Nachweise
- \`SkatRules.test.ts\`: **18 / 18 Tests bestanden**.
- \`SkatGame.test.ts\`: **4 / 4 Tests bestanden**.
- \`ActivityAnchors.test.ts\`: **Bestanden**.
- Gesamtsuite Client: **604 / 604 Tests bestanden (113 Testdateien)**.
- Monorepo Build Gate: \`npx pnpm -r build\` -> **Exit Code 0** (fehlerfrei).
`;

const projectUpdateBody = `### 🏆 Meilenstein S3 – Karten- und Würfeltische: 100% ABGESCHLOSSEN

Der gesamte Meilenstein **S3 – Karten- und Würfeltische** wurde vollständig implementiert, fachlich auditiert, getestet und in Linear abgenommen:

1. **H4R-72 (Done):** Autoritativer Tischkern für Karten und Würfel mit privaten Spielersichten.
2. **H4R-74 (Done):** Poker als getrennte servergeführte Texas-Hold'em-Variante mit Hand-Rankings, Side-Pots und Bot-Verhalten.
3. **H4R-88 (Done):** Coin-Spenden und Spieleinsätze mit atomaren Transfers, WalletService-Settlement und Anti-Farming.
4. **H4R-73 (Done):** Mäxchen mit vollständigem 36-Würfel-Rangsystem (21 Mäxchen, Pasche, Normalwürfe), Becher-Verdeckung, Bluff-Erkennung, Strafleben und sichtbarem Regelwerk.
5. **H4R-75 (Done):** Skat mit 3 aktiven Sitzen, 32 Karten, offiziellem Reizstufenbaum, Skat-Aufnahme/Drücken, Farb-/Grand-/Nullspielen, strikter Bedienpflicht, Spitzenzählung und Überreizungsprüfung.

**Qualitäts- und Build-Status:**
- **604 / 604 Client-Tests bestanden (113 Testdateien)**.
- **15 / 15 Server-Tests bestanden**.
- **14 / 14 World-Contracts-Tests bestanden**.
- **Monorepo Build Gate (\`npx pnpm -r build\`): EXIT 0**.
`;

async function main() {
  console.log(`Updating issue ${ISSUE_ID} to state ${DONE_STATE_ID}...`);
  const updateRes = await queryLinear(`
    mutation UpdateIssue($id: String!, $stateId: String!) {
      issueUpdate(id: $id, input: { stateId: $stateId }) {
        success
        issue {
          id
          identifier
          state { id name }
        }
      }
    }
  `, { id: ISSUE_ID, stateId: DONE_STATE_ID });
  console.log('Update result:', JSON.stringify(updateRes));

  console.log('Adding acceptance comment...');
  const commentRes = await queryLinear(`
    mutation AddComment($issueId: String!, $body: String!) {
      commentCreate(input: { issueId: $issueId, body: $body }) {
        success
        comment { id createdAt }
      }
    }
  `, { issueId: ISSUE_ID, body: commentBody });
  console.log('Comment result:', JSON.stringify(commentRes));

  console.log('Posting Milestone S3 completion update...');
  const milestoneUpdateRes = await queryLinear(`
    mutation CreateProjectUpdate($projectId: String!, $body: String!, $health: ProjectUpdateHealth!) {
      projectUpdateCreate(input: {
        projectId: $projectId,
        body: $body,
        health: $health
      }) {
        success
        projectUpdate { id createdAt }
      }
    }
  `, {
    projectId: PROJECT_ID,
    body: projectUpdateBody,
    health: 'onTrack'
  });
  console.log('Milestone S3 update result:', JSON.stringify(milestoneUpdateRes));
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});

