const apiKey = process.env.LINEAR_API_KEY;
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const DONE_STATE_ID = 'db62e07a-b203-4c39-b934-a47234b9ae2f';
const ISSUE_ID = '98f1485a-65b8-4366-b1a6-f23ffa2dffe6'; // H4R-79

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

const commentBody = `### ✅ Abnahme-Nachweis & Fertigstellung H4R-79

**Issue:** H4R-79: Pferderennen mit autoritativen Checkpoints, Zielzeit und Ergebnis umsetzen
**Meilenstein:** S4 – Kino, Pferderennen und Erinnerungsorte
**Status:** **Done**

#### 1. Erfüllte Akzeptanzkriterien
- [x] **Server startet und stoppt Zeit, prüft Checkpoint-Reihenfolge samt kontinuierlicher Route und zulässiger Bewegung; Clientzeit nicht gewertet:**
  - Autoritativer Serverraum \`HorseRaceRoom\` in \`apps/server/src/rooms/HorseRaceRoom.ts\`.
  - Servergeführter Countdown (3, 2, 1, 0) über \`start_race\`; Vorwärtsbewegung und Rennfortschritt vor Ablauf des Countdowns sind serverseitig gesperrt (Position bleibt am Starttor geklemmt).
  - Wanduhr-Serverzeitmessung (\`serverStartTime\`, \`serverFinishTime\`): Die Zielzeit (\`finishTimeMs\`) wird ausschließlich aus der serverseitigen Differenz \`(now - serverStartTime) + penaltySeconds * 1000\` berechnet; vom Client gemeldete Zeiten werden verworfen.
  - Strenge Checkpoint-Reihenfolge: Ein Checkpoint kann nur bestätigt werden, wenn \`claimedGate === currentGate + 1\` ist. Überspringen von Checkpoints wird abgewiesen (\`CHECKPOINT_SKIPPED\`).
  - Physische Näheprüfung: Gates können nur gewertet werden, wenn der Teilnehmer sich innerhalb von $\\le 12$m des autoritativen Routen-Gates befindet (\`GATE_OUT_OF_RANGE\`).
  - Routenkontinuität & Teleportations-Schutz: Positionsänderungen $> 15$m in einem Updateschritt werden als ungültig erkannt, verwerfen die Bewegung, belegen den Reiter mit $+5$s Strafe und setzen ihn kontrolliert zurück.

- [x] **Gleiche Route für Solo-Zeitfahren und privates Rennen, sicheres Respawn/Retire außerhalb anderer Startplätze:**
  - Identische 24-Checkpoint-Strecke für Solo-Zeitfahren (\`circuit-sprint\`, \`valentine-kart\`) und Mehrspieler-Sessions auf Basis der validierten Valentine-Straßenroute (\`course.json\`).
  - Startaufstellung in versetztem Starterfeld (\`laneOffset = ±1.5m\`, \`rowOffset = -2.5m\`), um Überschneidungen zu verhindern.
  - Sichere Bergung (\`recoverRider\`): Rückversetzung erfolgt an die zuletzt bestätigte Passage mit einem seitlichen Versatz von $+2.0$m außerhalb der Rennlinie und außerhalb der Startboxen.
  - Freiwilliger Rücktritt (\`retire\`): Setzt \`isDisqualified = true\` und ermöglicht den verbleibenden Reitern einen ungestörten Rennabschluss.

- [x] **Checkpointüberspringen, Teleport, Gegenrichtung, Start vor Countdown, Disconnect und Zeitgleichheit in Zwei-Client-Lauf geprüft:**
  - Automatisierte Testsuite \`apps/server/src/rooms/HorseRaceRoom.test.ts\` (5 Tests):
    - \`prevents forward movement before countdown finishes\`: Start vor Countdown verhindert.
    - \`rejects checkpoint skipping and out-of-order passage claims\`: Überspringen von Toren strikt abgewiesen.
    - \`detects teleportation and applies +5s penalty with safe recovery\`: Teleport-Erkennung, Strafzeitaufschlag und seitliche Bergung verifiziert.
    - \`calculates server-authoritative finish time and ignores client time\`: Reine Serverzeitmessung inklusive Strafzeitverrechnung nachgewiesen.
    - \`handles two clients, disconnect, and deterministic tie ranking (Zeitgleichheit)\`:
      - Disconnect eines Teilnehmers (\`isDisconnected = true\`) blockiert das Rennen der anderen Fahrer nicht.
      - Zeitgleichheit (\`finishTimeMs\` auf die Millisekunde identisch) wird deterministisch als Gleichstand mit geteiltem Rang 1 (\`rank: 1\` für beide) ausgewertet.
  - Vollständige 3D-Simulationstests in \`RaceSimulation.test.ts\` (21 Tests):
    - Reale Strecken- und Wandkollision, Boxenausfahrt, Galoppausdauer, Minimap und Kurvenverhalten.

#### 2. Test- und Build-Nachweise
- \`HorseRaceRoom.test.ts\`: **5 / 5 Tests bestanden**.
- \`RaceSimulation.test.ts\`: **21 / 21 Tests bestanden**.
- \`TwoClientFoundation.test.ts\`: **Bestanden**.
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

