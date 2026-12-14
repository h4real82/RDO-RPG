import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { accountRuntime } from '../accounts/AccountRuntime';
import { hashPassword } from '../accounts/ScryptAuth';
import { hashToken } from '../accounts/AccountHttp';
import { createLiveOpsApp } from './LiveOpsHttp';

test('private LiveOps uses current owner access and separate revocable sessions', async () => {
  const priorDatabase = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'memory';
  const accounts = accountRuntime();
  if (priorDatabase === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = priorDatabase;
  const origin = 'https://liveops-staging.rdo-rpg.de';
  const key = randomBytes(32).toString('hex');
  const password = randomBytes(20).toString('hex');
  await accounts.ready;
  const owner = await accounts.store!.registerNative({
    email: 'owner@example.test', displayName: 'Ops Owner', passwordHash: await hashPassword(password),
  });
  const player = await accounts.store!.registerNative({
    email: 'player@example.test', displayName: 'Spieler', passwordHash: await hashPassword(password),
  });
  const priorWrites = process.env.RDO_LIVEOPS_WRITES;
  delete process.env.RDO_LIVEOPS_WRITES;
  const listener = createLiveOpsApp(accounts, origin, key).listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const address = listener.address();
  assert.ok(address && typeof address !== 'string');
  const url = 'http://127.0.0.1:' + address.port;
  const login = (requestOrigin: string) => fetch(url + '/auth/login', {
    method: 'POST',
    headers: { 'x-liveops-service': key, 'content-type': 'application/json',
      origin: requestOrigin, 'x-rdo-request': '1' },
    body: JSON.stringify({ identifier: 'owner@example.test', password }),
  });
  const get = (path: string, cookie: string) => fetch(url + path, { headers: { 'x-liveops-service': key, cookie } });
  try {
    assert.equal((await fetch(url + '/data/session')).status, 403);
    assert.equal((await get('/data/users', '')).status, 401);
    assert.equal((await login(origin)).status, 403);
    await accounts.db!.query('update public.player_profiles set is_owner=true where account_id=$1', [owner.id]);
    assert.equal((await login('https://staging.rdo-rpg.de')).status, 403);
    const signedIn = await login(origin);
    assert.equal(signedIn.status, 200);
    assert.deepEqual(await signedIn.json(), { ok: true });
    const setCookie = signedIn.headers.get('set-cookie') ?? '';
    assert.match(setCookie, /^__Host-rdo_liveops=.+; Path=\/; HttpOnly; Secure; SameSite=Strict$/);
    const cookie = setCookie.split(';')[0];
    const raw = cookie.slice(cookie.indexOf('=') + 1);
    assert.equal(await accounts.store!.session(hashToken(raw)), null);
    assert.equal((await get('/data/users', 'rdo_session=' + raw)).status, 401);
    const users = await (await get('/data/users?search=Ops', cookie)).json();
    assert.deepEqual(users, { writable: false, users: [{
      id: owner.id, name: 'Ops Owner', role: 'user', owner: true, banned: false, muted: false,
    }], more: false });
    assert.deepEqual(await (await get('/data/users?search=no-match', cookie)).json(), { writable: false, users: [], more: false });
    assert.equal((await get('/data/metrics', cookie)).status, 200);
    const mutate = (requestOrigin: string) => fetch(url + '/data/users/' + player.id + '/action', {
      method: 'POST',
      headers: { 'x-liveops-service': key, 'content-type': 'application/json',
        origin: requestOrigin, 'x-rdo-request': '1', cookie },
      body: JSON.stringify({ action: 'set_mute', value: true }),
    });
    assert.equal((await mutate(origin)).status, 404);
    process.env.RDO_LIVEOPS_WRITES = '1';
    assert.equal((await mutate('https://staging.rdo-rpg.de')).status, 403);
    assert.equal((await mutate(origin)).status, 200);
    assert.equal((await mutate(origin)).status, 200);
    assert.equal((await accounts.store!.profile(player.id)).isMuted, true);
    const audit = await accounts.db!.query('select actor_id from public.admin_audit_logs where target_id=$1', [player.id]);
    assert.deepEqual(audit.rows, [{ actor_id: owner.id }]);
    await accounts.db!.query('update public.player_profiles set is_owner=false where account_id=$1', [owner.id]);
    assert.equal((await get('/data/users', cookie)).status, 403);
    await accounts.db!.query('update public.player_profiles set is_owner=true where account_id=$1', [owner.id]);
    await accounts.store!.revoke(hashToken('liveops:' + raw));
    assert.equal((await get('/data/metrics', cookie)).status, 401);
  } finally {
    await new Promise<void>(resolve => listener.close(() => resolve()));
    await accounts.close?.();
    if (priorWrites === undefined) delete process.env.RDO_LIVEOPS_WRITES;
    else process.env.RDO_LIVEOPS_WRITES = priorWrites;
  }
});
