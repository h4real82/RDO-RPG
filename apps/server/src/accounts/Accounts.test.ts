import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve, join, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { AccountStore, type Database } from './AccountStore';
import { migrateAccounts } from './AccountMigrations';
import express from 'express';
import { createServer } from 'node:http';
import { createAccountRouter, hashToken } from './AccountHttp';

function wrapDb(db: PGlite): Database {
  return {
    query: async (text, values) => {
      if (!values || values.length === 0) {
        const res = await db.exec(text);
        const last = Array.isArray(res) ? res[res.length - 1] : res;
        return { rows: last?.rows ?? [] };
      }
      const res = await db.query(text, values as any[]);
      return { rows: res.rows };
    },
    transaction: async (run) => db.transaction(async tx => run({
      query: async (text, values) => {
        if (!values || values.length === 0) {
          const res = await tx.exec(text);
          const last = Array.isArray(res) ? res[res.length - 1] : res;
          return { rows: last?.rows ?? [] };
        }
        const res = await tx.query(text, values as any[]);
        return { rows: res.rows };
      }
    }))
  };
}

async function fixture(dataDir?: string) {
  const pglite = new PGlite({ dataDir, extensions: { pgcrypto } });
  const db = wrapDb(pglite);
  await migrateAccounts(db);
  const store = new AccountStore(db);
  return { pglite, db, store };
}

test('email-first registration and recovery prove possession before provisioning or resetting', async () => {
  const { pglite, db, store } = await fixture();
  const origin = 'http://localhost:4180';
  const deliveries: { address: string; purpose: string; token: string }[] = [];
  const app = express();
  app.use(express.json());
  app.use('/api', createAccountRouter({
    origin, store, emailVerification: true, challengeRequired: true,
    registrationChallenge: { siteKey: 'test', verify: async token => token === 'approved' },
    sendMail: async (address, purpose, token) => { deliveries.push({ address, purpose, token }); },
  }));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}/api`;
  const email = 'player@example.org';
  const password = 'chosen-by-mailbox-owner';
  const headers = { origin, 'content-type': 'application/json', 'x-rdo-request': '1' };
  const post = (route: string, values: object) => fetch(base + '/auth/' + route, {
    method: 'POST', headers, body: JSON.stringify(values),
  });
  try {
    assert.equal((await post('register', { email, displayName: 'Player' })).status, 400);
    const registration = await post('register', { email, displayName: 'Player', challengeToken: 'approved', password: 'attacker-chosen-password' });
    assert.equal(registration.status, 202);
    assert.equal(registration.headers.has('set-cookie'), false);
    assert.deepEqual(await registration.json(), { state: 'verification-required' });
    assert.equal((await db.query('select * from public.player_profiles')).rows.length, 0);
    assert.equal((await post('login', { email, password })).status, 401);
    assert.equal(deliveries.length, 1);
    assert.equal((await db.query('select token_hash from public.pending_registrations')).rows[0].token_hash, hashToken(deliveries[0].token));
    assert.equal((await post('resend', { email })).status, 202);
    assert.equal(deliveries.length, 1);
    await db.query("update public.pending_registrations set sent_at=now()-interval '3 minutes',token_expires_at=now()-interval '1 minute'");
    const priorToken = deliveries[0].token;
    assert.equal((await post('verify', { type: 'email', tokenHash: priorToken, password })).status, 400);
    assert.equal((await post('resend', { email })).status, 202);
    const tokenHash = deliveries[1].token;
    const confirmations = await Promise.all([
      post('verify', { type: 'email', tokenHash, password }),
      post('verify', { type: 'email', tokenHash, password }),
    ]);
    assert.deepEqual(confirmations.map(response => response.status).sort(), [200, 400]);
    assert.equal(confirmations.some(response => response.headers.has('set-cookie')), false);
    assert.equal((await db.query('select * from public.coin_entries')).rows.length, 1);
    assert.equal((await post('login', { email, password: 'attacker-chosen-password' })).status, 401);
    const login = await post('login', { email, password });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie')?.split(';')[0];
    assert(cookie);
    const known = await post('password-reset', { email });
    const unknown = await post('password-reset', { email: 'unknown@example.org' });
    assert.equal(known.status, 202);
    assert.equal(unknown.status, 202);
    assert.deepEqual(await known.json(), await unknown.json());
    assert.equal(deliveries.length, 3);
    assert.equal(deliveries[2].purpose, 'recovery');
    const reset = { tokenHash: deliveries[2].token, password: 'new-mailbox-password' };
    assert.equal((await post('password-reset/confirm', reset)).status, 200);
    assert.equal((await post('password-reset/confirm', reset)).status, 400);
    assert.equal((await fetch(base + '/me', { headers: { cookie } })).status, 401);
    assert.equal((await post('login', { email, password })).status, 401);
    assert.equal((await post('login', { email, password: reset.password })).status, 200);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await pglite.close();
  }
});

test('native account bootstrap is idempotent for coins and inventory', async () => {
  const { pglite, db, store } = await fixture();
  try {
    const identity = { id: '00000000-0000-4000-8000-000000000111', displayName: 'Martha' };
    const a = await store.ensureAccount(identity);
    const b = await store.ensureAccount(identity);
    assert.equal(a.id, b.id);
    assert.equal(a.coins, '5000');
    assert.equal(b.coins, '5000');
    assert.equal(a.characterId, b.characterId);
    assert.equal((await db.query('select * from public.coin_entries')).rows.length, 1);
    assert.equal(a.inventory[0].quantity, 3);
    await store.consumeItem(a.id, a.inventory[0].id, 'consume-one');
    await store.consumeItem(a.id, a.inventory[0].id, 'consume-one');
    assert.equal((await store.profile(a.id)).inventory[0].quantity, 2);
    const other = await store.ensureAccount({ id: '00000000-0000-4000-8000-000000000222', displayName: 'Other' });
    await assert.rejects(store.consumeItem(other.id, a.inventory[0].id, 'steal'));
    assert.equal((await store.profile(a.id)).inventory[0].quantity, 2);
    await assert.rejects(store.book(a.id, 'start-bonus', 1, 'changed payload'));
    await assert.rejects(store.book(a.id, 'overspend', -5001, 'spend'));
    assert.equal((await store.profile(a.id)).coins, '5000');
  } finally {
    await pglite.close();
  }
});

test('disk-backed PGlite restores the same profile, consumed item and ledger after restart', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rdo-accounts-'));
  let pglite: PGlite | undefined;
  try {
    const first = await fixture(folder);
    pglite = first.pglite;
    const a = await first.store.ensureAccount({ id: '00000000-0000-4000-8000-000000000444', displayName: 'Persistent' });
    await first.store.consumeItem(a.id, a.inventory[0].id, 'use-before-restart');
    await first.store.book(a.id, 'earned-before-restart', 25, 'Test reward');
    await pglite.close();
    pglite = undefined;

    pglite = new PGlite({ dataDir: folder, extensions: { pgcrypto } });
    const reopened = new AccountStore(wrapDb(pglite));
    const restored = await reopened.profile(a.id);
    assert.equal(restored.characterId, a.characterId);
    assert.equal(restored.coins, '5025');
    assert.equal(restored.inventory[0].quantity, 2);
    const again = await reopened.ensureAccount({ id: '00000000-0000-4000-8000-000000000444', displayName: 'Changed name' });
    assert.equal(again.id, a.id);
    assert.equal(again.coins, '5025');
  } finally {
    await pglite?.close();
    const safe = resolve(folder);
    if (!safe.startsWith(resolve(tmpdir()) + sep) || !safe.includes('rdo-accounts-')) {
      throw new Error('Unexpected fixture folder');
    }
    await rm(safe, { recursive: true, force: true });
  }
});

test('native register, email login, token verify/recovery, bank sell and logout work without external auth providers', async () => {
  const { pglite, db, store } = await fixture();
  const app = express();
  app.use(express.json());
  app.use('/api', createAccountRouter({ origin: 'http://localhost:4180', encryptionKey: Buffer.alloc(32, 7), store }));
  const server = createServer(app);
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + (server.address() as any).port;
  const headers = { 'content-type': 'application/json', origin: 'http://localhost:4180', 'x-rdo-request': '1' };

  try {
    const emailAddr = 'player@example.org';
    const initialPass = 'correct-password-123';
    const updatedPass = 'new-correct-password-456';

    const reg = await fetch(base + '/api/auth/register', {
      method: 'POST',
      headers,
      body: JSON.stringify({ displayName: 'Mail Cowboy', email: emailAddr, password: initialPass })
    });
    assert.equal(reg.status, 201);
    const regData = await reg.json() as any;
    assert.equal(regData.profile.displayName, 'Mail Cowboy');
    assert.equal(regData.profile.coins, '5000');

    // Duplicate registration must fail
    const dupReg = await fetch(base + '/api/auth/register', {
      method: 'POST',
      headers,
      body: JSON.stringify({ displayName: 'Mail Cowboy', email: emailAddr, password: initialPass })
    });
    assert.equal(dupReg.status, 400);

    const login = async (pw = initialPass) =>
      fetch(base + '/api/auth/login', { method: 'POST', headers, body: JSON.stringify({ email: emailAddr, password: pw, remember: true }) });

    assert.equal((await login('wrong-password')).status, 401);
    const signIn = await login();
    assert.equal(signIn.status, 200);
    const cookie = signIn.headers.getSetCookie().find(v => v.startsWith('rdo_session='))!;
    assert.ok(cookie.includes('HttpOnly'));
    assert.ok(cookie.includes('SameSite=Lax'));

    const own = await fetch(base + '/api/me', { headers: { cookie: cookie.split(';')[0] } });
    assert.equal(own.status, 200);
    const a = await own.json() as any;
    assert.equal(a.profile.coins, '5000');
    assert.equal(a.profile.displayName, 'Mail Cowboy');
    assert.equal(a.capabilities.password, true);

    // Recovery token flow via native auth_tokens
    const rawRecoveryToken = randomBytes(32).toString('base64url');
    await store.createAuthToken(emailAddr, 'reset', hashToken(rawRecoveryToken));
    const wrongPurpose = await fetch(base + '/api/auth/verify', {
      method: 'POST',
      headers,
      body: JSON.stringify({ tokenHash: rawRecoveryToken, type: 'email' })
    });
    assert.equal(wrongPurpose.status, 400);

    const recovery = await fetch(base + '/api/auth/verify', {
      method: 'POST',
      headers,
      body: JSON.stringify({ tokenHash: rawRecoveryToken, type: 'recovery' })
    });
    assert.equal(recovery.status, 200);
    const recoveryCookie = recovery.headers.getSetCookie().find(v => v.startsWith('rdo_session='))!;
    assert.equal((await fetch(base + '/api/me', { headers: { cookie: recoveryCookie.split(';')[0] } })).status, 403);

    assert.equal((await fetch(base + '/api/auth/password-reset', { method: 'POST', headers, body: JSON.stringify({ email: emailAddr }) })).status, 503);
    const updated = await fetch(base + '/api/auth/password-update', {
      method: 'POST',
      headers: { ...headers, cookie: recoveryCookie.split(';')[0] },
      body: JSON.stringify({ password: updatedPass })
    });
    assert.equal(updated.status, 200);
    assert.equal((await fetch(base + '/api/me', { headers: { cookie: recoveryCookie.split(';')[0] } })).status, 401);
    assert.equal((await fetch(base + '/api/me', { headers: { cookie: cookie.split(';')[0] } })).status, 401);

    const bankLogin = await login(updatedPass);
    assert.equal(bankLogin.status, 200);
    const bankCookie = bankLogin.headers.getSetCookie().find(v => v.startsWith('rdo_session='))!.split(';')[0];
    const bank = await fetch(base + '/api/me/bank', { headers: { cookie: bankCookie } });
    assert.equal(bank.status, 200);
    const bankData = await bank.json() as any;
    const saleHeaders = { ...headers, cookie: bankCookie };
    assert.equal((await fetch(base + '/api/me/bank/sell', {
      method: 'POST',
      headers: { ...saleHeaders, origin: 'https://evil.example' },
      body: JSON.stringify({ itemId: bankData.profile.inventory[0].id, requestId: 'http-sale-one' })
    })).status, 403);

    const sell = () => fetch(base + '/api/me/bank/sell', {
      method: 'POST',
      headers: saleHeaders,
      body: JSON.stringify({ itemId: bankData.profile.inventory[0].id, requestId: 'http-sale-one', coins: 999999 })
    });
    assert.equal((await sell()).status, 200);
    const retry = await sell();
    assert.equal((await retry.json() as any).profile.coins, '5025');

    const logout = await fetch(base + '/api/auth/logout', { method: 'POST', headers: { ...headers, cookie: bankCookie }, body: '{}' });
    assert.equal(logout.status, 200);
    assert.equal((await fetch(base + '/api/me', { headers: { cookie: bankCookie } })).status, 401);
  } finally {
    await new Promise<void>(r => server.close(() => r()));
    await pglite.close();
  }
});

test('session expiry, Discord uniqueness and gameplay fencing survive repository recreation', async () => {
  const { pglite, db, store } = await fixture();
  try {
    const a = await store.ensureAccount({ id: '00000000-0000-4000-8000-000000000111', displayName: 'A' });
    const b = await store.ensureAccount({ id: '00000000-0000-4000-8000-000000000222', displayName: 'B' });
    await store.linkDiscord(a.id, { id: '123456789012345678', name: 'Discord A', avatar: null });
    await assert.rejects(store.linkDiscord(b.id, { id: '123456789012345678', name: 'Imposter', avatar: null }));
    assert.equal((await store.profile(a.id)).discord?.name, 'Discord A');

    await store.createSession('hashed-token', a.id, 'encrypted-session', false);
    assert.equal((await store.session('hashed-token'))?.account_id, a.id);
    await db.query("update public.app_sessions set expires_at=now()-interval '1 second'");
    assert.equal(await store.session('hashed-token'), null);

    const lease = await store.acquireLease(a.id, 'session-a');
    await assert.rejects(store.acquireLease(a.id, 'session-b'));
    await db.query("update public.gameplay_leases set expires_at=now()-interval '1 second'");
    const next = await store.acquireLease(a.id, 'session-b');
    assert.ok(next > lease);
    await assert.rejects(store.checkpoint(a.id, 'session-a', lease, { x: 1, y: 2, z: 3, mapVersion: 'test' }));
    await store.checkpoint(a.id, 'session-b', next, { x: 1, y: 2, z: 3, mapVersion: 'test' });
    assert.equal((await db.query('select checkpoint from public.gameplay_leases')).rows[0].checkpoint.x, 1);
  } finally {
    await pglite.close();
  }
});

test('bank sales are owned, atomic, server priced and retry-safe', async () => {
  const { pglite, db, store } = await fixture();
  try {
    const a = await store.ensureAccount({ id: '00000000-0000-4000-8000-000000000411', displayName: 'Seller' });
    const b = await store.ensureAccount({ id: '00000000-0000-4000-8000-000000000422', displayName: 'Other' });
    const item = a.inventory[0].id;
    await assert.rejects(store.sellItem(b.id, item, 'foreign-sale'));
    await store.sellItem(a.id, item, 'sale-one');
    await store.sellItem(a.id, item, 'sale-one');
    const profile = await store.profile(a.id);
    assert.equal(profile.coins, '5025');
    assert.equal(profile.inventory[0].quantity, 2);
    await assert.rejects(store.consumeItem(a.id, item, 'sale-one'));
    await store.consumeItem(a.id, item, 'eat-one');
    await assert.rejects(store.sellItem(a.id, item, 'eat-one'));
    await store.sellItem(a.id, item, 'sale-last');
    await assert.rejects(store.sellItem(a.id, item, 'empty'));
    assert.equal((await store.profile(a.id)).coins, '5050');
    await db.query("update public.inventory_items set quantity=1,item_id='wooden_sword' where id=$1", [item]);
    await assert.rejects(store.sellItem(a.id, item, 'unknown'));
    await db.query("update public.inventory_items set item_id='potion_red' where id=$1", [item]);
    await store.book(a.id, 'bank-sale:rollback-sale', 1, 'forced conflict');
    await assert.rejects(store.sellItem(a.id, item, 'rollback-sale'));
    assert.equal((await store.profile(a.id)).inventory[0].quantity, 1);
    const attempts = await Promise.allSettled([store.sellItem(a.id, item, 'race-sale-a'), store.sellItem(a.id, item, 'race-sale-b')]);
    assert.equal(attempts.filter(r => r.status === 'fulfilled').length, 1);
    await db.query('update public.inventory_items set quantity=1 where id=$1', [item]);
    assert.equal((await store.profile(a.id)).inventory[0].quantity, 1);
    assert.equal((await store.profile(a.id)).coins, '5076');
  } finally {
    await pglite.close();
  }
});
