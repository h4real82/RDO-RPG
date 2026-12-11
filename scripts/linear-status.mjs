import fs from 'node:fs';

const apiKey = process.env.LINEAR_API_KEY || (fs.existsSync('.linear_key') ? fs.readFileSync('.linear_key', 'utf8').trim() : null);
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
  const query = `
    query {
      project(id: "ee455f7e-d0ae-4fb7-861d-f2579cf6a372") {
        name
        projectMilestones {
          nodes {
            id
            name
            status
            progress
            issues {
              nodes {
                id
                identifier
                title
                description
                state { id name type }
              }
            }
          }
        }
      }
    }
  `;
  const data = await queryLinear(query);
  for (const m of data.project.projectMilestones.nodes) {
    console.log(`\n=== Milestone: ${m.name} (${m.id}) [status: ${m.status}, progress: ${m.progress}%] ===`);
    for (const issue of m.issues.nodes) {
      console.log(`  [${issue.state.name}] ${issue.identifier}: ${issue.title}`);
    }
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

