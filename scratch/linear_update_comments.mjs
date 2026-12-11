import fs from 'node:fs';

const apiKey = fs.readFileSync('.linear_key', 'utf8').trim();

async function queryLinear(query, variables = {}) {
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey
    },
    body: JSON.stringify({ query, variables })
  });
  const json = await response.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

async function main() {
  const data = await queryLinear(`
    query {
      issues(filter: { number: { in: [123, 127, 120, 126] } }) {
        nodes {
          id
          identifier
          number
          title
          state {
            name
          }
        }
      }
    }
  `);

  console.log('Issues found:', data.issues.nodes);
}

main().catch(console.error);
