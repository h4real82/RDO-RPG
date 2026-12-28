import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { accountRuntime } from '../accounts/AccountRuntime';
import { hashPassword } from '../accounts/ScryptAuth';
import { hashToken } from '../accounts/AccountHttp';
import { createDashboardApp } from './DashboardHttp';
import { ServerTelemetry } from './ServerTelemetry';

test('private Dashboard uses current owner access and separate revocable sessions', async () => {
  const priorDatabase = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'memory';
  const accounts = accountRuntime();
  if (priorDatabase === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = priorDatabase;
  const origin = 'https://dashboard-staging.rdo-rpg.de';
  const key = randomBytes(32).toString('hex');
  const password = randomBytes(20).toString('hex');
  await accounts.ready;
  const owner = await accounts.store!.registerNative({
    email: 'owner@example.test', displayName: 'Ops Owner', passwordHash: await hashPassword(password),
  });
  const player = await accounts.store!.registerNative({
    email: 'player@example.test', displayName: 'Spieler', passwordHash: await hashPassword(password),
  });
  const priorWrites = process.env.RDO_DASHBOARD_WRITES;
  delete process.env.RDO_DASHBOARD_WRITES;
  const telemetry = new ServerTelemetry();
  telemetry.recordSingleplayerHeartbeat({ sessionId: 'sp-test-1', displayName: 'SoloTest', saveId: null });
  const listener = createDashboardApp(
    accounts,
    origin,
    key,
    async () => ({ rooms: 1, players: 2 }),
    telemetry
  ).listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const address = listener.address();
  assert.ok(address && typeof address !== 'string');
  const url = 'http://127.0.0.1:' + address.port;
  const login = (requestOrigin: string, identifier = 'owner@example.test') => fetch(url + '/auth/login', {
    method: 'POST',
    headers: { 'x-dashboard-service': key, 'content-type': 'application/json',
      origin: requestOrigin, 'x-rdo-request': '1' },
    body: JSON.stringify({ identifier, password }),
  });
  const get = (path: string, cookie: string) => fetch(url + path, { headers: { 'x-dashboard-service': key, cookie } });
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
    assert.match(setCookie, /^__Host-rdo_dashboard=.+; Path=\/; HttpOnly; Secure; SameSite=Strict$/);
    const cookie = setCookie.split(';')[0];
    const raw = cookie.slice(cookie.indexOf('=') + 1);
    assert.equal(await accounts.store!.session(hashToken(raw)), null);
    assert.equal((await get('/data/users', 'rdo_session=' + raw)).status, 401);
    const users = await (await get('/data/users?search=Ops', cookie)).json();
    assert.deepEqual(users, { writable: false, users: [{
      id: owner.id, name: 'Ops Owner', email: 'owner@example.test', emailConfirmed: true, role: 'user', owner: true, banned: false, muted: false,
    }], more: false });
    assert.deepEqual(await (await get('/data/users?search=no-match', cookie)).json(), { writable: false, users: [], more: false });
    const metricsRes = await get('/data/metrics', cookie);
    assert.equal(metricsRes.status, 200);
    const metricsPayload = await metricsRes.json();
    assert.equal(metricsPayload.targetTickHz, 20);
    assert.equal(metricsPayload.host.ramBytes, null);
    assert.deepEqual(metricsPayload.host.containers, { server: null, client: null, caddy: null, dashboard: null });
    assert.ok(Array.isArray(metricsPayload.rooms));
    assert.equal(typeof metricsPayload.process.nodeVersion, 'string');
    const mutate = (requestOrigin: string) => fetch(url + '/data/users/' + player.id + '/action', {
      method: 'POST',
      headers: { 'x-dashboard-service': key, 'content-type': 'application/json',
        origin: requestOrigin, 'x-rdo-request': '1', cookie },
      body: JSON.stringify({ action: 'set_mute', value: true }),
    });
    assert.equal((await mutate(origin)).status, 404);
    process.env.RDO_DASHBOARD_WRITES = '1';
    assert.equal((await mutate('https://staging.rdo-rpg.de')).status, 403);
    assert.equal((await mutate(origin)).status, 200);
    assert.equal((await mutate(origin)).status, 200);
    assert.equal((await accounts.store!.profile(player.id)).isMuted, true);
    const audit = await accounts.db!.query('select actor_id from public.admin_audit_logs where target_id=$1', [player.id]);
    assert.deepEqual(audit.rows, [{ actor_id: owner.id }]);
    for (const role of ['admin', 'gamemaster', 'user'] as const) {
      const identifier = role + '@roles.example.test';
      const fixture = await accounts.store!.registerNative({ email: identifier, displayName: role,
        passwordHash: await hashPassword(password) });
      await accounts.db!.query('update public.player_profiles set role=$1 where account_id=$2', [role, fixture.id]);
      const loginResult = await login(origin, identifier);
      if (role === 'user') { assert.equal(loginResult.status, 403); continue; }
      assert.equal(loginResult.status, 200);
      const roleCookie = loginResult.headers.get('set-cookie')!.split(';')[0];
      assert.equal((await (await get('/data/session', roleCookie)).json()).role, role);
      const overview = await (await get('/data/overview', roleCookie)).json();
      assert.equal(overview.databaseAvailable, role === 'admin' ? null : undefined);
      assert.equal((await get('/data/metrics', roleCookie)).status, role === 'admin' ? 200 : 403);
      assert.equal((await get('/data/users', roleCookie)).status, 200);
      assert.equal((await get('/data/database-health', roleCookie)).status, 403);
      assert.equal((await get('/data/audit', roleCookie)).status, role === 'admin' ? 200 : 403);
      assert.equal((await get('/data/export?format=json', roleCookie)).status, 403);
      if (role === 'gamemaster') {
        const gmUsers = await (await get('/data/users', roleCookie)).json();
        assert.equal(gmUsers.users[0]?.email, null);
      }
      const svcRoleRes = await get('/data/service-health', roleCookie);
      assert.equal(svcRoleRes.status, role === 'admin' ? 200 : 403);
      if (role === 'admin') {
        const svcAdminJson = await svcRoleRes.json();
        assert.equal(svcAdminJson.roleScope, 'admin');
        assert.deepEqual(svcAdminJson.svc6Ads, { status: 'reachable' });
        assert.equal(svcAdminJson.svc1Edge.publicOrigin.origin, null);
      }
      const insRoleRes = await get('/data/insights', roleCookie);
      assert.equal(insRoleRes.status, 200);
      const insRoleJson = await insRoleRes.json();
      assert.equal(insRoleJson.roleScope, role);
      if (role === 'gamemaster') {
        assert.equal(insRoleJson.i2Auth, null);
        assert.equal(insRoleJson.i7CreatorAds, null);
      } else {
        assert.equal(insRoleJson.i7CreatorAds.ads, null);
      }
      const denied = await fetch(url + '/data/users/' + player.id + '/action', {
        method: 'POST', headers: { 'x-dashboard-service': key, 'content-type': 'application/json',
          origin, 'x-rdo-request': '1', cookie: roleCookie },
        body: JSON.stringify({ action: 'set_owner', value: true }),
      });
      assert.equal(denied.status, 403);
      await accounts.db!.query("update public.player_profiles set role='user' where account_id=$1", [fixture.id]);
      assert.equal((await get('/data/session', roleCookie)).status, 403);
    }
    await accounts.db!.query('update public.player_profiles set is_owner=false where account_id=$1', [owner.id]);
    assert.equal((await get('/data/users', cookie)).status, 403);
    assert.equal((await get('/data/database-health', cookie)).status, 403);
    await accounts.db!.query('update public.player_profiles set is_owner=true where account_id=$1', [owner.id]);

    const dbHealthResp = await get('/data/database-health', cookie);
    assert.equal(dbHealthResp.status, 200);
    const dbHealthJson = await dbHealthResp.json();
    assert.equal(dbHealthJson.engine.reachable, true);
    assert.equal(dbHealthJson.migrations.status, 'ok');

    const cleanupResp = await fetch(url + '/data/database-health/cleanup', {
      method: 'POST',
      headers: { 'x-dashboard-service': key, 'content-type': 'application/json', origin, 'x-rdo-request': '1', cookie },
      body: JSON.stringify({}),
    });
    assert.equal(cleanupResp.status, 200);

    const svcOwnerResp = await get('/data/service-health', cookie);
    assert.equal(svcOwnerResp.status, 200);
    const svcOwnerJson = await svcOwnerResp.json();
    assert.equal(svcOwnerJson.roleScope, 'owner');
    assert.equal(typeof svcOwnerJson.svc6Ads.totalCampaigns, 'number');

    const auditResp = await get('/data/audit?source=dashboard', cookie);
    assert.equal(auditResp.status, 200);
    const auditJson = await auditResp.json();
    assert.equal(auditJson.roleScope, 'owner');
    assert.ok(auditJson.entries.length >= 1);

    const exportJsonResp = await get('/data/export?format=json', cookie);
    assert.equal(exportJsonResp.status, 200);
    const exportCsvResp = await get('/data/export?format=csv', cookie);
    assert.equal(exportCsvResp.status, 200);
    assert.match(exportCsvResp.headers.get('content-type') ?? '', /^text\/csv/);

    await accounts.db!.query(
      `insert into public.gameplay_leases (account_id, session_id, expires_at)
       values ($1, 'lease-sess-1', now() + interval '30 seconds')
       on conflict (account_id) do update set session_id = excluded.session_id, expires_at = excluded.expires_at`,
      [player.id]
    );
    const unlockResp = await fetch(url + '/data/users/' + player.id + '/action', {
      method: 'POST',
      headers: { 'x-dashboard-service': key, 'content-type': 'application/json', origin, 'x-rdo-request': '1', cookie },
      body: JSON.stringify({ action: 'unlock_lease' }),
    });
    assert.equal(unlockResp.status, 200);
    assert.equal((await unlockResp.json()).unlockedLease, true);

    const resetResp = await fetch(url + '/data/users/' + player.id + '/action', {
      method: 'POST',
      headers: { 'x-dashboard-service': key, 'content-type': 'application/json', origin, 'x-rdo-request': '1', cookie },
      body: JSON.stringify({ action: 'trigger_password_reset' }),
    });
    assert.equal(resetResp.status, 200);

    // Account detail, edit, pending registration activation, staging invite & delete with double confirmation
    const detailResp = await get('/data/users/' + player.id, cookie);
    assert.equal(detailResp.status, 200);
    const detail = await detailResp.json();
    assert.equal(detail.profile.display_name, 'Spieler');
    assert.equal(detail.credentials.email, 'player@example.test');

    const postLive = (path: string, body: unknown) => fetch(url + path, {
      method: 'POST', headers: { 'x-dashboard-service': key, 'content-type': 'application/json',
        origin, 'x-rdo-request': '1', cookie },
      body: JSON.stringify(body),
    });

    const editResp = await postLive('/data/users/' + player.id + '/action', {
      action: 'update_profile', displayName: 'SheriffEdited', coins: 250, confirmEmail: true,
    });
    assert.equal(editResp.status, 200);
    const editedDetail = await (await get('/data/users/' + player.id, cookie)).json();
    assert.equal(editedDetail.profile.display_name, 'SheriffEdited');
    assert.equal(editedDetail.wallets.singleplayer, '250');

    const badDelete = await postLive('/data/users/' + player.id + '/action', {
      action: 'delete_account', confirmName: 'WrongName',
    });
    assert.equal(badDelete.status, 400);
    const okDelete = await postLive('/data/users/' + player.id + '/action', {
      action: 'delete_account', confirmName: 'SheriffEdited',
    });
    assert.equal(okDelete.status, 200);
    assert.equal((await get('/data/users/' + player.id, cookie)).status, 404);

    await accounts.db!.query(
      `insert into public.pending_registrations (email_normalized, email, display_name, token_hash, token_expires_at)
       values ('pending@example.test', 'pending@example.test', 'PendingCowboy', 'hash-pending-1', now() + interval '1 hour')`
    );
    const regs = await (await get('/data/registrations', cookie)).json();
    assert.equal(regs.registrations.length, 1);
    const actResp = await postLive('/data/registrations/activate', { emailNormalized: 'pending@example.test' });
    assert.equal(actResp.status, 200);
    const actJson = await actResp.json();
    assert.equal(actJson.email, 'pending@example.test');
    assert.ok(actJson.temporaryPassword);
    await accounts.db!.query("update public.player_profiles set role='admin' where account_id=$1", [actJson.accountId]);
    const activatedLogin = await fetch(url + '/auth/login', {
      method: 'POST',
      headers: { 'x-dashboard-service': key, 'content-type': 'application/json', origin, 'x-rdo-request': '1' },
      body: JSON.stringify({ identifier: 'pending@example.test', password: actJson.temporaryPassword }),
    });
    assert.equal(activatedLogin.status, 200);

    const priorInviteKey = process.env.RDO_STAGING_INVITE_KEY;
    const priorMailKey = process.env.RDO_MAIL_API_KEY;
    const priorMailFrom = process.env.RDO_MAIL_FROM;
    process.env.RDO_STAGING_INVITE_KEY = Buffer.alloc(32, 7).toString('base64');
    delete process.env.RDO_MAIL_API_KEY;
    delete process.env.RDO_MAIL_FROM;
    try {
      const ovJson = await (await get('/data/overview', cookie)).json();
      assert.equal(ovJson.rooms, 2);
      assert.equal(ovJson.players, 3);
      assert.equal(ovJson.multiplayerRooms, 1);
      assert.equal(ovJson.multiplayerPlayers, 2);
      assert.equal(ovJson.singleplayer, 1);

      const invResp = await postLive('/data/staging-invites', { note: 'iPhone Safari' });
      assert.equal(invResp.status, 201);
      const invJson = await invResp.json();
      assert.ok(invJson.url.includes('#token='));

      await accounts.db!.query(
        `update public.staging_invites
         set redeemed_at = now(), redeemed_ip = '203.0.113.42', user_agent = 'iPhone/Safari', last_seen_at = now()
         where invite_id = $1`,
        [invJson.inviteId]
      );
      const invList = await (await get('/data/staging-invites', cookie)).json();
      assert.equal(invList.invites[0].note, 'iPhone Safari');
      assert.equal(invList.invites[0].redeemed_ip, '203.0.113.42');
      assert.equal(invList.invites[0].online, true);

      const badMail = await postLive('/data/staging-invites/send-mail', { email: 'not-an-email' });
      assert.equal(badMail.status, 400);
      const unconfMail = await postLive('/data/staging-invites/send-mail', { email: 'tester@example.com' });
      assert.equal(unconfMail.status, 503);

      const noConfirmRevoke = await postLive('/data/staging-invites/revoke', { inviteId: invJson.inviteId });
      assert.equal(noConfirmRevoke.status, 400);
      const okRevoke = await postLive('/data/staging-invites/revoke', { inviteId: invJson.inviteId, confirm: true });
      assert.equal(okRevoke.status, 200);

      const afterRevokeList = await (await get('/data/staging-invites', cookie)).json();
      assert.ok(afterRevokeList.invites[0].revoked_at);
      assert.equal(afterRevokeList.invites[0].online, false);
    } finally {
      if (priorInviteKey === undefined) delete process.env.RDO_STAGING_INVITE_KEY;
      else process.env.RDO_STAGING_INVITE_KEY = priorInviteKey;
      if (priorMailKey === undefined) delete process.env.RDO_MAIL_API_KEY;
      else process.env.RDO_MAIL_API_KEY = priorMailKey;
      if (priorMailFrom === undefined) delete process.env.RDO_MAIL_FROM;
      else process.env.RDO_MAIL_FROM = priorMailFrom;
    }

    await accounts.store!.revoke(hashToken('dashboard:' + raw));
    assert.equal((await get('/data/metrics', cookie)).status, 401);
  } finally {
    await new Promise<void>(resolve => listener.close(() => resolve()));
    await accounts.close?.();
    if (priorWrites === undefined) delete process.env.RDO_DASHBOARD_WRITES;
    else process.env.RDO_DASHBOARD_WRITES = priorWrites;
  }
});
