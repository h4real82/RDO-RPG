import fs from 'node:fs';

function resolveTripoKey() {
  if (process.env.TRIPO_API_KEY) {
    return process.env.TRIPO_API_KEY.trim();
  }
  if (fs.existsSync('.env')) {
    const envContent = fs.readFileSync('.env', 'utf8');
    const match = envContent.match(/^TRIPO_API_KEY=(.+)$/m);
    if (match) return match[1].trim();
  }
  if (fs.existsSync('.tripo_key')) {
    return fs.readFileSync('.tripo_key', 'utf8').trim();
  }
  return '';
}

const key = resolveTripoKey();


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

