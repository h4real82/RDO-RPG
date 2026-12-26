import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import express from 'express';
import { accountBudgetGroup, allowedOrigin, createAuthBudget, exactProxyPeers, forwardedAddress } from './AuthPolicy';

test('auth budgets reject repeated identities with Retry-After and isolate identities on shared IPs', async () => {
  const app = express();
  app.set('trust proxy', exactProxyPeers('192.0.2.1'));
  app.use(express.json());
  const budget = createAuthBudget();
  app.post('/auth/login', (req, res, next) => budget(req, res, next, accountBudgetGroup(req.path)),
    (req, res) => res.json({ ip: req.ip }));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const login = (identifier: string, claimedIP: number) => fetch(`http://127.0.0.1:${address.port}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `198.51.100.${claimedIP}` },
    body: JSON.stringify({ identifier }),
  });
  try {
    for (let i = 0; i < 8; i++) {
      const response = await login(i % 2 ? 'Player@example.org' : 'player@example.org', i + 1);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).ip, '127.0.0.1');
    }
    const limited = await login('player@example.org', 10);
    assert.equal(limited.status, 429);
    assert.match(limited.headers.get('retry-after') ?? '', /^[1-9]\d?$/);
    assert.equal((await login('someone-else@example.org', 10)).status, 200);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('rejects proxy subnets and similar-looking origins', () => {
  const trust = exactProxyPeers('192.0.2.17,10.0.0.0/8');
  assert.equal(trust('::ffff:192.0.2.17'), true);
  assert.equal(trust('192.0.2.18'), false);
  assert.equal(trust('10.0.0.4'), false);
  assert.equal(allowedOrigin('https://staging.rdo-rpg.de.attacker.invalid', 'https://staging.rdo-rpg.de'), false);
  assert.equal(forwardedAddress('192.0.2.17', '198.51.100.1, 198.51.100.2', trust), '198.51.100.2');
  assert.equal(forwardedAddress('192.0.2.18', '198.51.100.2', trust), '192.0.2.18');
});
