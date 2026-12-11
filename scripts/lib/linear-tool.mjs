import fs from 'node:fs';

const apiKey = process.env.LINEAR_API_KEY || (fs.existsSync('.linear_key') ? fs.readFileSync('.linear_key', 'utf8').trim() : null);
if (!apiKey) {
  console.error('LINEAR_API_KEY is required');
  process.exit(1);
}

const TEAM_ID = 'f9659a6c-df94-4fae-adc3-c204a68545e8';

export async function linearQuery(query, variables = {}) {
  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey
    },
    body: JSON.stringify({ query, variables })
  });
  const data = await res.json();
  if (data.errors) {
    throw new Error(`Linear GraphQL Error: ${JSON.stringify(data.errors)}`);
  }
  return data.data;
}

export async function getWorkflowStates() {
  const query = `
    query($teamId: ID!) {
      team(id: $teamId) {
        states {
          nodes {
            id
            name
            type
          }
        }
      }
    }
  `;
  const data = await linearQuery(query, { teamId: TEAM_ID });
  return data.team.states.nodes;
}

export async function updateIssue(id, input) {
  const query = `
    mutation UpdateIssue($id: String!, $input: IssueUpdateInput!) {
      issueUpdate(id: $id, input: $input) {
        success
        issue {
          id
          identifier
          title
          state { id name }
        }
      }
    }
  `;
  const data = await linearQuery(query, { id, input });
  return data.issueUpdate.issue;
}

export async function addComment(issueId, body) {
  const query = `
    mutation CreateComment($input: CommentCreateInput!) {
      commentCreate(input: $input) {
        success
        comment {
          id
          url
        }
      }
    }
  `;
  const data = await linearQuery(query, { input: { issueId, body } });
  return data.commentCreate.comment;
}

if (process.argv[1].endsWith('linear-tool.mjs')) {
  getWorkflowStates().then(states => {
    console.log('Workflow States:');
    for (const s of states) {
      console.log(`- ${s.name} (${s.id}) [${s.type}]`);
    }
  }).catch(console.error);
}

