const apiKey = process.env.LINEAR_API_KEY;
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const DONE_STATE_ID = 'db62e07a-b203-4c39-b934-a47234b9ae2f';
const ISSUE_ID = '9c26f5b9-f08e-417a-a37e-d2d19550137c'; // H4R-73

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

const commentBody = `### ✅ Abnahme-Nachweis & Fertigstellung H4R-73

**Issue:** H4R-73: Mäxchen mit festem Regelsatz und sichtbarer Anleitung implementieren
**Meilenstein:** S3 – Karten- und Würfeltische
**Status:** **Done**

#### 1. Erfüllte Akzeptanzkriterien
- [x] **Versionierter Regelsatz: zwei Würfel, 21 als Mäxchen, Pasche, Normalwürfe, Ansagen/Weitergeben/Anzweifeln, begrenzte Runden:**
  - Deterministische Rangauswertung aller 36 Würfelkombinationen in 21 diskrete Ränge (\`MaexchenRules.ts\`):
    - Normalwürfe (31 bis 65, Ränge 1–14).
    - Pasche (11 bis 66, Ränge 15–20).
    - Höchster Wurf: 21 (Mäxchen, Rang 21).
  - Spielphasenmodell: Würfeln unter dem verdeckten Becher (\`ROLLING\`), Ansagepflicht (\`ANNOUNCING\`, muss Vorwert strikt überbieten oder lügen), Übergabe an den Folgespieler (\`CHALLENGING\`), Aufdecken/Anzweifeln (\`RESOLVING\`).
  - Lebenspunktesystem: Jeder Spieler startet mit 6 Leben (\`INITIAL_LIVES\`). Bei normaler Lüge/Falschansage verliert der Überführte 1 Leben; bei aufgedecktem echten Mäxchen verliert der Anzweifelnde 2 Leben (\`PENALTY_LIVES_MAEXCHEN = 2\`).
  - Turnus- und Rundenbegrenzung bis zum letzten verbleibenden Spieler (\`status: completed\`).

- [x] **Spieler sieht nur eigene erlaubte Information; Reihenfolge, Challenges, Ausstieg, Zeitlimit und Ergebnis nachvollziehbar:**
  - Private Spielersicht: Der gewürfelte Becherinhalt (\`secretDice\`) ist ausschließlich für den aktiven Würfler sichtbar (\`privateState\`), Zuschauer und Gegenspieler sehen nur \`diceHidden: true\` bis zum Aufdecken.
  - Klare UI-Phasenanzeige in \`MaexchenGame.ts\`: Würfelbecher-Animation, geheime Wurfbox, Ansagemenü mit Validierung (ungültige Ansagen $\\le$ Voransage werden disabled), Anzweifeln-/Weiterspielen-Buttons.
  - Saubere Spielabmeldung und Aufräumen (\`dispose()\`) ohne verbleibende Listener oder Timer.

- [x] **Rangfolge-Grenzfälle, Bluff, Disconnect und Mehrfachrequest getestet; kein Echtgeldeinsatz, feste Regeln in UI einsehbar:**
  - Vollständige Regeltests in \`MaexchenRules.test.ts\` (6 Tests):
    - Alle 36 Würfelpaare deterministisch sortiert und Rangfolge geprüft (\`21\` > \`66\` > \`11\` > \`65\` > \`31\`).
    - Validierung höherer Ansagen, Bluff-Erkennung und Straflebenabzug.
    - Bot-Entscheidungslogik für lokales Übungsspiel mit risikoadaptiver Anzweifel-Schwelle.
  - UI- und Interaktionstests in \`MaexchenGame.test.ts\` (3 Tests):
    - Rendern des Spiels, Becherwurf, geheime Ansage und Auflösung.
    - Integriertes, modales Regel- und Anleitungshandbuch mit Versionshinweis (\`v1.0.0\`, Hausregeln, Würfelhierarchie, Punkteverlust).
  - Register- und Verortungsprüfung in \`ActivityAnchors.test.ts\`:
    - Valide Einbindung in \`data/reference/minigames/maexchen/game.json\` und Variante \`valentine-maexchen-practice.json\`.
    - Georeferenzierter Aktions-Anchor \`maexchen-table\` im Smithfield's Saloon (\`smithfields-saloon/building.json\`).

#### 2. Test- und Build-Nachweise
- \`npx vitest run apps/client/src/game/minigames/maexchen\`: **9 / 9 Tests bestanden**.
- \`npx vitest run apps/client/src/game/venues/ActivityAnchors.test.ts\`: **Bestanden**.
- Gesamtsuite Client: **582 / 582 Tests bestanden (111 Testdateien)**.
- Monorepo Build Gate: \`npx pnpm -r build\` -> **Exit Code 0** (fehlerfrei).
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
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});

