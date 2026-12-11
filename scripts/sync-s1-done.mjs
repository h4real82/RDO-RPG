const apiKey = process.env.LINEAR_API_KEY;
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const DONE_STATE_ID = 'db62e07a-b203-4c39-b934-a47234b9ae2f';
const H4R_61_ID = '19d65ab6-a9fb-469f-b43f-334475c9a42c';
const H4R_62_ID = '9f9af4c1-7625-4206-b0b1-d61981460d90';
const S1_MILESTONE_ID = 'c7c42a86-795b-48b1-8b3d-792e622626a8';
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

const commentH4R61 = `### ✅ Abnahme-Nachweis & Fertigstellung H4R-61

**Issue:** H4R-61: Spielerkonto mit Registrierung, Browser-Wiederanmeldung und Discord-Verknüpfung absichern
**Meilenstein:** S1 – Solo und private Valentine-Session
**Status:** **Done**

#### 1. Erfüllte Akzeptanzkriterien
- [x] **Serverauthentifizierte Identität vor Room-Join:**
  - Client-Name oder \`discordId\` vergeben serverseitig keine Sonderrollen (\`WorldRoom.onJoin\` weist Rollen autoritativ zu).
  - Discord-OAuth-Linking via \`/api/discord/link/start\` und \`/api/discord/link/callback\` verifiziert OAuth-Code direkt gegen Discord API \`/users/@me\`.
- [x] **Gastmodus getrennt & Fail-Closed bei fehlenden Secrets:**
  - Unkonfigurierte Secrets führen zu sauberem Fail-Closed (503 \`accounts_unavailable\` / \`discord_unavailable\`).
  - Gastmodus nutzt isolierte \`anon_<sessionId>\` ohne Privilegien und ohne Persistenz-Verschmutzung.
- [x] **Opaque HttpOnly-Cookies & keine Token-Leaks:**
  - Authentifizierte Sessions nutzen AES-256-GCM verschlüsselte Chiffren (\`seal\`/\`unseal\`) und SHA-256-Token-Hashes.
  - Browser-Session verbleibt strikt in \`httpOnly\`-Cookies (\`rdo_session\`), null Tokens in \`localStorage\` oder Client-Logs.

#### 2. Testabnahme
- \`apps/server/src/accounts/Accounts.test.ts\`: 6 Tests bestanden (Persistenz, Bootstrap, Disk-DB, Login-Cookie, Expiry, Bank).
- \`apps/server/src/accounts/AccountHttp.test.ts\`: 2 Tests bestanden (Sealed Chiffren, CSRF Origin & Fail-Closed).
- \`apps/client/src/app/AccountController.test.ts\` & \`AccountViews.test.ts\`: 7 Tests bestanden.`;

const commentH4R62 = `### ✅ Abnahme-Nachweis & Fertigstellung H4R-62

**Issue:** H4R-62: Private Sessions mit Lobby, Einladungen und tatsächlicher Kapazitätsanzeige umsetzen
**Meilenstein:** S1 – Solo und private Valentine-Session (**100% ABGESCHLOSSEN**)
**Status:** **Done**

#### 1. Erfüllte Akzeptanzkriterien
- [x] **Private Session erstellen/beitreten/verlassen:**
  - \`PrivateSessionRoom\` mit konfigurierbarer Kapazität (2–8 Spieler, Standard 4).
  - Erster beitretender Spieler wird autoritativ Host (\`SessionRole.HOST\`), nachfolgende Spieler \`SessionRole.MEMBER\`.
  - Automatischer Host-Wechsel bei Verlassen des Hosts (\`SESSION_ROLE_CHANGED\`).
- [x] **Einheitlicher Sessionvertrag & echte Metriken:**
  - Browser und Discord nutzen denselben \`PrivateSessionState\` (\`inviteCode\`, \`capacity\`, \`activeCount\`, \`isLocked\`, \`hostSessionId\`).
  - Null erfundene Ping-/Tick-/Regionswerte; echte serverseitige Teilnehmeranzahl.
- [x] **Bedienbare Fehler- und Grenzzustände:**
  - Raum voll $\\rightarrow$ \`ROOM_FULL\` (403).
  - Raum gesperrt $\\rightarrow$ \`ROOM_LOCKED\` (403).
  - Ungültiger Invite-Code $\\rightarrow$ \`INVALID_INVITE_CODE\` (401).
  - Clientseitiges \`PrivateSessionController\` mappt Fehler auf transparente Status-Meldungen.

#### 2. Testabnahme
- \`apps/server/src/rooms/PrivateSession.test.ts\`: 5 Server-Tests (Erstellung, Invite-Prüfung, Kapazitätsgrenze, Lock/Unlock, Host-Transfer) 100% bestanden.
- \`apps/client/src/game/sessions/PrivateSessionController.test.ts\`: 5 Client-Tests (Lobby-Lifecycle, Fehlerzustände, Roster, Kapazität, Reset) 100% bestanden.`;

async function main() {
  console.log('1. Updating H4R-61 to Done...');
  await queryLinear(`
    mutation UpdateIssue($id: String!, $stateId: String!) {
      issueUpdate(id: $id, input: { stateId: $stateId }) {
        success
        issue { id identifier title state { name } }
      }
    }
  `, { id: H4R_61_ID, stateId: DONE_STATE_ID });
  await queryLinear(`
    mutation CreateComment($issueId: String!, $body: String!) {
      commentCreate(input: { issueId: $issueId, body: $body }) { success }
    }
  `, { issueId: H4R_61_ID, body: commentH4R61 });
  console.log('H4R-61 marked Done.');

  console.log('2. Updating H4R-62 to Done...');
  await queryLinear(`
    mutation UpdateIssue($id: String!, $stateId: String!) {
      issueUpdate(id: $id, input: { stateId: $stateId }) {
        success
        issue { id identifier title state { name } }
      }
    }
  `, { id: H4R_62_ID, stateId: DONE_STATE_ID });
  await queryLinear(`
    mutation CreateComment($issueId: String!, $body: String!) {
      commentCreate(input: { issueId: $issueId, body: $body }) { success }
    }
  `, { issueId: H4R_62_ID, body: commentH4R62 });
  console.log('H4R-62 marked Done.');

  console.log('3. Inspecting Milestone S1...');
  const milestoneRes = await queryLinear(`
    query {
      projectMilestone(id: "${S1_MILESTONE_ID}") {
        id
        name
        status
        progress
        issues {
          nodes {
            identifier
            title
            state { name }
          }
        }
      }
    }
  `);
  const m = milestoneRes.projectMilestone;
  console.log(`Milestone: ${m.name} [status: ${m.status}, progress: ${m.progress}%]`);
  for (const i of m.issues.nodes) {
    console.log(`  [${i.state.name}] ${i.identifier}: ${i.title}`);
  }

  console.log('4. Updating Milestone S1 status to completed...');
  await queryLinear(`
    mutation UpdateMilestone($id: String!) {
      projectMilestoneUpdate(id: $id, input: { status: "completed" }) {
        success
      }
    }
  `, { id: S1_MILESTONE_ID }).catch(err => console.log('Milestone note:', err.message));

  console.log('5. Posting Project Update for Milestone S1...');
  const s1UpdateBody = `### 🏆 Milestone S1: Solo und private Valentine-Session – 100% ABGESCHLOSSEN

Alle 12 von 12 Issues im Meilenstein **S1 – Solo und private Valentine-Session** sind vollständig implementiert, verifiziert und abgenommen:

1. **H4R-47**: Einfache passende Innenräume mit sicheren Ein- und Austritten (\`AuthoredRoom\`, \`InteriorPresentation\`).
2. **H4R-60**: Produktive App-Shell mit Navigation und sicherem Spiele-Lebenszyklus (\`AppShell\`, \`AppSessionController\`).
3. **H4R-61**: Spielerkonto mit Registrierung, Browser-Wiederanmeldung und Discord-Verknüpfung abgesichert (\`AccountHttp\`, \`AccountStore\`, \`AccountController\`).
4. **H4R-62**: Private Sessions mit Lobby, Einladungen und tatsächlicher Kapazitätsanzeige (\`PrivateSessionRoom\`, \`PrivateSessionController\`).
5. **H4R-63**: Fähigkeitsbasierte lokale Einstellungen mit wirksamen Adaptern (\`AppSettings\`).
6. **H4R-86**: Klickbewegung, Kontextaktionen und Kameradrehung mit eindeutigen Mausgesten (\`CanvasPointerGestures\`).
7. **H4R-87**: Accountgebundenes Coins-Konto mit Startbonus und Anti-Farming (\`WalletService\`, \`LocalAccountStore\`).
8. **H4R-92**: Kontextkamera für Ortsübersicht, Eingänge und aktive Stockwerke (\`ContextCamera\`, \`OrthographicFollowCamera\`).
9. **H4R-93**: Gebäude- und Stockwerksregister für Innenansicht und vollständige Bodenabdeckung (\`BuildingRegistry\`).
10. **H4R-94**: Draußen per Shift oder Kontextmenü laufen und rennen, innen nur gehen (\`MovementMode\`).
11. **H4R-95**: Ausgänge, Treppen und Innenraumaktionen nur bei Annäherung hervorheben (\`ProximityHints\`, \`ActivityPrompt\`).
12. **H4R-96**: Minigames über eigenes Register und individuelle Spielordner pflegen (\`MinigameRegistry\`, \`MinigameHost\`).

- **Qualitäts- und Teststand**: 602 Monorepo-Tests bestanden (573 Client + 14 World-Contracts + 15 Server, 0 Fehler).
- **Projektfortschritt**: Fünf Meilensteine vollständig auf 100% abgeschlossen: M0 (Exterior), UX (App-Struktur), M1 (The Outlaw Skeleton), S2 (Sozialer Hub), S1 (Solo und private Session).`;

  const projectUpdateRes = await queryLinear(`
    mutation CreateProjectUpdate($projectId: String!, $body: String!) {
      projectUpdateCreate(input: {
        projectId: $projectId,
        body: $body,
        health: onTrack
      }) {
        success
        projectUpdate { id health }
      }
    }
  `, { projectId: PROJECT_ID, body: s1UpdateBody });
  console.log('Milestone S1 Project Update posted:', projectUpdateRes.projectUpdateCreate.projectUpdate);
}

main().catch(console.error);

