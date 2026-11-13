import fs from 'node:fs';

const key = fs.readFileSync('.tripo_key', 'utf8').trim();

async function check() {
  console.log('Testing key prefix:', key.slice(0, 8) + '...');
  
  // Try getting user / balance info
  const endpoints = [
    'https://openapi.tripo3d.ai/v3/user/balance',
    'https://openapi.tripo3d.ai/v3/account/balance',
    'https://openapi.tripo3d.ai/v2/openapi/user/balance',
    'https://openapi.tripo3d.ai/v3/user'
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        }
      });
      const data = await res.json().catch(() => null);
      console.log(url, 'Status:', res.status, 'Response:', data);
    } catch (e) {
      console.log(url, 'Error:', e.message);
    }
  }
}

check().catch(console.error);

