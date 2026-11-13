const apiKey = process.env.LINEAR_API_KEY;
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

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

async function main() {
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

main().catch(console.error);

