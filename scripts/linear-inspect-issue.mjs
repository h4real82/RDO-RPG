import fs from 'node:fs';

const apiKey = process.env.LINEAR_API_KEY || (fs.existsSync('.linear_key') ? fs.readFileSync('.linear_key', 'utf8').trim() : null);
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const issueId = process.argv[2] || 'H4R-65';

async function main() {
  const query = `
    query($id: String!) {
      issue(id: $id) {
        id
        identifier
        title
        description
        state { id name }
        projectMilestone { id name }
      }
    }
  `;
  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey
    },
    body: JSON.stringify({ query, variables: { id: issueId } })
  });
  const data = await res.json();
  console.log(JSON.stringify(data.data.issue, null, 2));
}

main().catch(console.error);

