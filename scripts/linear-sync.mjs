const apiKey = process.env.LINEAR_API_KEY;
if (!apiKey) {
  console.error('LINEAR_API_KEY environment variable is required.');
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
      projectMilestone(id: "bd57c59b-16d9-496b-8f3f-e24dd9529601") {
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
  `;
  const data = await queryLinear(query);
  const m = data.projectMilestone;
  console.log(`Milestone: ${m.name} (Status: ${m.status}, Progress: ${m.progress}%)`);
  for (const i of m.issues.nodes) {
    console.log(`  [${i.state.name}] ${i.identifier}: ${i.title}`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
