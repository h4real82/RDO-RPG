const apiKey = process.env.LINEAR_API_KEY;
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const DONE_STATE_ID = 'db62e07a-b203-4c39-b934-a47234b9ae2f';
const ISSUE_ID = 'bdd24a25-c944-4ecd-be95-27c8070e7841'; // H4R-65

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

const commentBody = `### ✅ Abnahme-Nachweis & Fertigstellung H4R-65

**Issue:** H4R-65: Sessionrollen, Textchat und Moderation für gemeinsame Inhalte abgrenzen
**Meilenstein:** S2 – Sozialer Hub, Bahnhof und Saloons (**100% ABGESCHLOSSEN**)
**Status:** **Done**

#### 1. Erfüllte Akzeptanzkriterien
- [x] **Host, Moderator und Mitglied serverseitig begrenzt; Host-Wechsel und Mehrfachverbindungen definiert:**
  - \`SessionRole\`: \`HOST\`, \`MODERATOR\`, \`MEMBER\` in \`@rdo-rpg/shared\` und \`WorldRoom.ts\`.
  - Genau 1 aktiver Host pro Raum (\`state.hostSessionId\`); erster beitretender Client wird automatisch Host.
  - Beförderung (\`promote_moderator\`), Degradierung (\`demote_moderator\`) und Übergabe (\`transfer_host\`) auf berechtigte Rollen begrenzt.
  - Automatischer Host-Nachfolgealgorithmus: Verlässt der Host den Raum, übernimmt prioritär ein aktiver Moderator, andernfalls das älteste aktive Mitglied (\`SESSION_ROLE_CHANGED\`).
  - Mehrfachverbindungs-Schutz: Verbindet sich derselbe Discord-Account neu, wird die vorherige Sitzung mit Schließcode 4002 getrennt und der Raumzustand bereinigt.
- [x] **Mute/Block/Report und Entfernen von Inhalten mit Längen-/Ratenlimits, keine ungefilterte HTML-Ausgabe:**
  - Längenlimit: Strikt $\\le 250$ Zeichen (\`MAX_CHAT_MESSAGE_LENGTH\`).
  - Ratenbegrenzung: Gleitfenster von maximal 5 Nachrichten pro 5 Sekunden (\`checkChatRateLimit\`); Überziehung führt zu \`CHAT_ERROR\` mit \`RATE_LIMITED\` und \`retryAfterMs\`.
  - HTML-/XSS-Sanitization: Vollständiges Stripping von HTML-Tags (\`<script>\`, \`<img>\`, etc.) und Entity-Escaping (\`&lt;\`, \`&gt;\`, etc.).
  - Sicheres DOM-Rendering: Ausschließlich DOM \`textContent\` in \`ChatController.renderMessageElement()\`.
  - Mute/Unmute: Host und Moderatoren können störende Spieler sitzungsweit stummschalten (\`RoomMessage.MUTE_PLAYER\`).
  - Client-Lokal-Block: Lokales Ausblenden von Beiträgen unerwünschter Nutzer (\`ChatController.blockUser\`).
  - Nachrichtenlöschung: Host/Moderatoren können beliebige, Autoren eigene Nachrichten entfernen (\`RoomMessage.DELETE_CHAT_MESSAGE\` / \`CHAT_DELETED\`).
  - Meldesystem: Jeder Teilnehmer kann Meldungen einreichen (\`RoomMessage.REPORT_PLAYER\`), serverseitig in \`moderationReports\` auditiert.
- [x] **Discord-Voice Plattformfunktion & Systemgrenze:**
  - Formalisiert in \`VOICE_PLATFORM_POLICY\`: Discord Voice verbleibt Plattformfunktion; Proximity Voice bleibt eigenständiger späterer Machbarkeitsauftrag.

#### 2. Testabnahme & Build Gate
- \`apps/server/src/rooms/ChatModeration.test.ts\`: 9 dedizierte Server-Tests (Rollen, Duplikate, Host-Wechsel, Sanitization, Ratenlimit, Mute, Löschen, Melden, Voice-Policy) 100% bestanden.
- \`apps/client/src/game/chat/ChatController.test.ts\`: 10 dedizierte Client-Tests (Sanitization, 250-Zeichen-Cap, Ratenlimit, Block, sicheres Rendering, Moderation, Voice-Policy) 100% bestanden.
- Gesamt-Testbestand: **597 Tests bestanden (568 Client + 14 World-Contracts + 15 Server, 0 Fehler)**.
- Monorepo Build Gate: \`npx pnpm -r build\` $\\rightarrow$ **Exit Code 0**.`;

async function main() {
  console.log('1. Updating H4R-65 state to Done...');
  const updateRes = await queryLinear(`
    mutation UpdateIssue($id: String!, $stateId: String!) {
      issueUpdate(id: $id, input: { stateId: $stateId }) {
        success
        issue {
          id
          identifier
          title
          state { name }
        }
      }
    }
  `, { id: ISSUE_ID, stateId: DONE_STATE_ID });
  console.log('Issue updated:', updateRes.issueUpdate.issue);

  console.log('2. Adding completion comment to H4R-65...');
  const commentRes = await queryLinear(`
    mutation CreateComment($issueId: String!, $body: String!) {
      commentCreate(input: { issueId: $issueId, body: $body }) {
        success
        comment {
          id
        }
      }
    }
  `, { issueId: ISSUE_ID, body: commentBody });
  console.log('Comment created:', commentRes.commentCreate.comment.id);

  console.log('3. Inspecting Milestone S2...');
  const milestoneRes = await queryLinear(`
    query {
      projectMilestone(id: "6f848657-0ffd-424c-97ca-e1127ad01c9c") {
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

  // 4. If progress is 100%, update milestone status to done and post project update
  if (m.progress === 100) {
    console.log('Updating milestone status to completed/done...');
    await queryLinear(`
      mutation UpdateMilestone($id: String!) {
        projectMilestoneUpdate(id: $id, input: { status: "completed" }) {
          success
        }
      }
    `, { id: m.id }).catch(err => console.log('Milestone status update note:', err.message));

    console.log('Posting Project Update for Milestone S2...');
    const updateBody = `### 🏆 Milestone S2: Sozialer Hub, Bahnhof und Saloons – 100% ABGESCHLOSSEN

Alle 8 von 8 Issues im Meilenstein **S2 – Sozialer Hub, Bahnhof und Saloons** sind vollständig implementiert, geprüft und abgenommen:

1. **H4R-64**: Ortsgebundene Aktivitäten mit Teilnahme, Sitzen und Rückkehr zur Welt gekapselt (\`VenueActivities\`, \`VenueDialog\`).
2. **H4R-65**: Sessionrollen (Host, Moderator, Mitglied), Mehrfachverbindungs-Schutz, Textchat mit Längen- & Ratenlimits, HTML-Filterung, Mute, Löschen, Melden und Discord-Voice-Abgrenzung (\`WorldRoom\`, \`ChatController\`).
3. **H4R-66**: Stations-Schaffner mit Sessionübersicht und Aktivitätsempfehlungen (\`StationDesk\`).
4. **H4R-67**: Stations-Infostand mit kontextbezogenem Mechanik-Handbuch und Übungsablauf.
5. **H4R-68**: Saloon-Treffpunkte mit lokaler Anwesenheit und Gesprächseinstieg.
6. **H4R-69**: Eigene Saloon-Getränkekarten mit Rollen und kosmetischer Bestellung (\`SaloonBar\`).
7. **H4R-70**: Musikquellen für Browser und Discord mit klarer Anbieterfähigkeit.
8. **H4R-71**: Saloon-Musik mit Host-Warteschlange und lokalen Lautstärken synchronisiert (\`MusicPlayer\`).

- **Qualitäts- und Teststand**: 597 Monorepo-Tests bestanden (0 Fehler), Build Gate \`npx pnpm -r build\` grün (Exit Code 0).
- **Projektfortschritt**: Vier Meilensteine vollständig auf 100% abgeschlossen: M0 (Exterior), UX (App-Struktur), M1 (The Outlaw Skeleton), S2 (Sozialer Hub).`;

    const projectUpdateRes = await queryLinear(`
      mutation CreateProjectUpdate($projectId: String!, $body: String!) {
        projectUpdateCreate(input: {
          projectId: $projectId,
          body: $body,
          health: onTrack
        }) {
          success
          projectUpdate {
            id
            health
          }
        }
      }
    `, {
      projectId: 'ee455f7e-d0ae-4fb7-861d-f2579cf6a372',
      body: updateBody
    });
    console.log('Project Update posted:', projectUpdateRes.projectUpdateCreate.projectUpdate);
  }
}

main().catch(console.error);

