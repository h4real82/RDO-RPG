import * as fs from 'node:fs';

const key = fs.readFileSync('.linear_key', 'utf8').trim();

async function main() {
  const query = `
    query GetStates {
      workflowStates {
        nodes {
          id
          name
          type
        }
      }
    }
  `;

  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: key },
    body: JSON.stringify({ query })
  });
  const json = await res.json();
  console.log('Workflow states:', json.data?.workflowStates?.nodes);

  // Find Done state
  const doneState = json.data?.workflowStates?.nodes?.find(s => s.type === 'completed' || s.name.toLowerCase() === 'done');
  console.log('Done state:', doneState);

  if (doneState) {
    const updateQuery = `
      mutation UpdateIssue($id: String!, $stateId: String!) {
        issueUpdate(id: $id, input: { stateId: $stateId }) {
          success
          issue {
            id
            identifier
            state {
              name
            }
          }
        }
      }
    `;
    const upRes = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: key },
      body: JSON.stringify({ query: updateQuery, variables: { id: "b2a8f2d3-0f91-4fae-b7ba-9c760def1c96", stateId: doneState.id } })
    });
    const upJson = await upRes.json();
    console.log('Issue updated:', JSON.stringify(upJson, null, 2));
  }
}

main().catch(console.error);

