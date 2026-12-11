import * as fs from 'node:fs';

const key = fs.readFileSync('.linear_key', 'utf8').trim();
async function run() {
  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: key },
    body: JSON.stringify({
      query: `{
        project(id: "ee455f7e-d0ae-4fb7-861d-f2579cf6a372") {
          id
          name
          projectMilestones {
            nodes {
              id
              name
            }
          }
        }
      }`
    })
  });
  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
}

run().catch(console.error);

