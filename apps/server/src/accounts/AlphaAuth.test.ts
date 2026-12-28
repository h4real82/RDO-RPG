import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { hashPassword } from './ScryptAuth';
import { hashToken, seal } from './AccountHttp';
import { INITIAL_OWNER_CONFIG } from './InitialOwnerSeed';

const loopback = 'http://127.0.0.1';
const ownerPassword = randomBytes(24).toString('base64url');
const playerPassword = randomBytes(24).toString('base64url');
const sessionKey = randomBytes(32).toString('base64');

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  const timeout = setTimeout(() => child.kill(), 5000);
  try {
    if (child.connected) child.send('shutdown');
    const [exitCode] = await exited;
    assert.equal(exitCode, 0, 'Server should close its database cleanly');
  } finally {
    clearTimeout(timeout);
  }
}

async function start(dir: string, bootstrap = true) {
  const script = process.env.RDO_AUTH_TEST_COMPILED === '1' ? 'dist/index.js' : 'src/index.ts';
  const child = spawn(process.execPath, [
    '--import', 'tsx', '-e',
    "process.on('message', () => process.emit('SIGTERM')); require(process.argv[1]);",
    resolve(__dirname, '../..', script)
  ], {
    cwd: resolve(__dirname, '../..'),
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '0',
      RDO_SERVER_HOST: '127.0.0.1',
      DATABASE_URL: 'pglite',
      PGLITE_DATA_DIR: dir,
      PUBLIC_ORIGIN: loopback,
      RDO_TRUSTED_ORIGINS: '',
      ACCOUNT_SESSION_KEY: sessionKey,
      RDO_INITIAL_OWNER_PASSWORD: bootstrap ? ownerPassword : '',
    }
  });
  let output = '';
  try {
    const port = await new Promise<string>((resolvePort, reject) => {
      const timer = setTimeout(() => reject(new Error('Server startup timed out: ' + output)), 15000);
      child.stdout?.on('data', chunk => {
        output += chunk;
        const port = output.match(/Listening on http:\/\/localhost:(\d+)/)?.[1];
        if (port && port !== '0') {
          clearTimeout(timer);
          resolvePort(port);
        }
      });
      child.stderr?.on('data', chunk => { output += chunk; });
      child.once('error', error => {
        clearTimeout(timer);
        reject(error);
      });
      child.once('exit', () => {
        clearTimeout(timer);
        reject(new Error(output));
      });
    });
    return { child, base: loopback + ':' + port };
  } catch (error) {
    child.kill();
    throw error;
  }
}

test('alpha HTTP account flow on disk-backed PGlite across a server restart', { timeout: 60000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rdo-alpha-auth-'));
  let runtime: Awaited<ReturnType<typeof start>> | undefined;
  try {
    runtime = await start(dir);
    async function request(path: string, expected: number, body?: unknown, cookie?: string) {
      const response = await fetch(runtime!.base + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          origin: loopback,
          ...(body === undefined ? {} : { 'content-type': 'application/json', 'x-rdo-request': '1' }),
          ...(cookie ? { cookie } : {})
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
      const result = await response.json() as any;
      assert.equal(response.status, expected, path + ': ' + (result.error ?? response.status));
      return { result, cookie: response.headers.getSetCookie()[0]?.split(';')[0], response };
    }
    const login = (identifier: string, password: string, expected = 200) =>
      request('/api/auth/login', expected, { identifier, password, remember: true });

    await request('/health', 200);
    const invalidJson = await fetch(runtime.base + '/api/auth/login', {
      method: 'POST',
      headers: { origin: loopback, 'content-type': 'application/json', 'x-rdo-request': '1' },
      body: '{',
    });
    assert.equal(invalidJson.status, 400);
    assert.deepEqual(await invalidJson.json(), { error: 'invalid_json' });
    await request('/api/me', 401);
    await request('/api/admin/status', 401);
    const owner = await login(INITIAL_OWNER_CONFIG.email, ownerPassword);
    assert.ok(owner.cookie);
    assert.match(owner.response.headers.get('set-cookie') ?? '', /HttpOnly/i);
    assert.equal(owner.result.profile.isOwner, true);
    assert.equal(owner.result.profile.role, 'admin');

    const playerEmail = 'alpha-player@example.test';
    const register = (email: string, displayName: string) =>
      request('/api/auth/register', 201, { email, displayName, password: playerPassword });
    const registration = await register(playerEmail, 'Alpha Player');
    assert.equal(registration.result.profile.role, 'user');
    const id = registration.result.profile.id;
    await register('name-collision@example.test', 'Alpha Player');
    assert.equal((await login('Alpha Player', playerPassword, 401)).result.error, 'invalid_credentials');
    assert.equal((await login(playerEmail, 'wrong-password', 401)).result.error, 'invalid_credentials');
    assert.equal((await login('missing@example.test', playerPassword, 401)).result.error, 'invalid_credentials');
    const player = await login(playerEmail.toUpperCase(), playerPassword);
    assert.ok(player.cookie);
    await request('/api/admin/assets/character-variants', 403, undefined, player.cookie);
    await request('/api/admin/dashboard/metrics', 403, undefined, player.cookie);
    await request('/api/editor/permissions', 401);
    assert.equal((await request('/api/editor/permissions', 200, undefined, player.cookie)).result.highestRole, 'guest');
    assert.equal((await request('/api/auth/password-reset', 503, { email: playerEmail })).result.error, 'password_reset_unavailable');

    const moderation = '/api/admin/dashboard/users/' + id + '/action';
    await request(moderation, 200, { action: 'update_role', role: 'admin' }, owner.cookie);
    assert.equal((await request('/api/me', 200, undefined, player.cookie)).result.profile.role, 'admin');
    const admin = await login(playerEmail, playerPassword);
    assert.ok(admin.cookie);
    assert.equal(admin.result.profile.isOwner, false);
    await request('/api/admin/assets/character-variants', 200, undefined, admin.cookie);
    await request('/api/admin/ads/services', 403, undefined, admin.cookie);
    await request('/api/admin/dashboard/metrics', 403, undefined, admin.cookie);
    await request('/api/admin/ads/services', 200, undefined, owner.cookie);
    await request('/api/admin/dashboard/metrics', 200, undefined, owner.cookie);
    await request(moderation, 400, { action: 'update_role', role: 'unknown' }, owner.cookie);
    await request(moderation, 503, { action: 'reset_password' }, owner.cookie);
    await request('/api/me', 200, undefined, admin.cookie);

    await stop(runtime.child);
    runtime = await start(dir, false);
    assert.equal((await request('/api/me', 200, undefined, admin.cookie)).result.profile.id, id);
    assert.equal((await request('/api/me', 200, undefined, owner.cookie)).result.profile.isOwner, true);
    await request('/api/admin/status', 200, undefined, admin.cookie);
    await request('/api/me', 200, undefined, player.cookie);

    await request(moderation, 200, { action: 'set_ban', isBanned: true }, owner.cookie);
    assert.equal((await request('/api/admin/status', 403, undefined, admin.cookie)).result.error, 'account_banned');
    assert.equal((await login(playerEmail, playerPassword, 403)).result.error, 'account_banned');
    await request(moderation, 200, { action: 'set_ban', isBanned: false }, owner.cookie);

    await request(moderation, 200, { action: 'update_role', role: 'user' }, owner.cookie);
    assert.equal((await request('/api/me', 200, undefined, admin.cookie)).result.profile.role, 'user');
    await request('/api/admin/assets/character-variants', 403, undefined, admin.cookie);
    await request(moderation, 200, { action: 'force_logout' }, owner.cookie);
    await request('/api/me', 401, undefined, admin.cookie);
    await request('/api/me', 401, undefined, player.cookie);

    await request(moderation, 200, { action: 'update_role', role: 'admin', isOwner: true }, owner.cookie);
    const replacementOwner = await login(playerEmail, playerPassword);
    assert.equal(replacementOwner.result.profile.isOwner, true);
    const changeFormerOwner = '/api/admin/dashboard/users/' + owner.result.profile.id + '/action';
    await request(changeFormerOwner, 200, { action: 'update_role', role: 'user', isOwner: false }, replacementOwner.cookie);
    await stop(runtime.child);
    runtime = await start(dir);
    assert.equal((await request('/api/me', 200, undefined, owner.cookie)).result.profile.isOwner, false);
    await request('/api/admin/status', 403, undefined, owner.cookie);
    assert.equal((await request('/api/editor/permissions', 200, undefined, owner.cookie)).result.highestRole, 'guest');
    await request('/api/admin/dashboard/metrics', 200, undefined, replacementOwner.cookie);
  } finally {
    try {
      if (runtime) await stop(runtime.child);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

test('alpha startup migrates a pre-journal database and keeps existing credentials, profile and session', { timeout: 60000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rdo-alpha-upgrade-'));
  const migrationsDir = resolve(__dirname, '../../migrations');
  const versions = (await readdir(migrationsDir)).filter(name => /^\d{14}_.+\.sql$/.test(name)).sort();
  const preJournalVersions = versions.filter(version => version < '20261211');
  const accountId = 'c0000000-0000-4000-8000-000000000001';
  const email = 'alpha-existing@example.test';
  const token = randomBytes(32).toString('base64url');
  const hash = hashToken(token);
  const headers = { cookie: 'rdo_session=' + token };
  const key = Buffer.from(sessionKey, 'base64');
  let runtime: Awaited<ReturnType<typeof start>> | undefined;
  try {
    const old = new PGlite(dir);
    try {
      for (const version of preJournalVersions) {
        await old.exec(await readFile(join(migrationsDir, version), 'utf8'));
      }
      await old.query(
        `insert into public.player_profiles (account_id, display_name, role)
         values ($1, 'Existing Admin', 'admin')`, [accountId]
      );
      await old.query(
        "insert into public.characters (account_id, username) values ($1, 'Existing Admin')", [accountId]
      );
      await old.query('insert into public.coin_accounts (account_id, balance) values ($1, 1234)', [accountId]);
      await old.query(
        `insert into public.user_credentials (account_id, email, email_normalized, password_hash)
         values ($1, $2, $2, $3)`, [accountId, email, await hashPassword(playerPassword)]
      );
      await old.query(
        `insert into public.app_sessions (token_hash, account_id, provider_cipher, persistent, expires_at, absolute_expires_at)
         values ($1, $2, $3, true, now() + interval '1 minute', now() + interval '90 days')`,
        [hash, accountId, seal({ native: true, accountId, email, role: 'admin', isOwner: false }, key)]
      );
      await old.query(
        `insert into public.editor_assignments (account_id, role)
         values ($1, 'server_admin'), ($1, 'server_admin')`, [accountId]
      );
    } finally {
      await old.close();
    }

    async function checkExistingSession(base: string) {
      const me = await fetch(base + '/api/me', { headers });
      assert.equal(me.status, 200);
      const { profile } = await me.json() as any;
      assert.equal(profile.id, accountId);
      assert.equal(profile.role, 'admin');
      assert.equal(profile.coins, '1234');
      const permissions = await fetch(base + '/api/editor/permissions', { headers });
      assert.equal(permissions.status, 200);
      const data = await permissions.json() as any;
      assert.equal(data.highestRole, 'server_admin');
      assert.equal(data.assignments.length, 1);
    }

    runtime = await start(dir, false);
    await checkExistingSession(runtime.base);
    const login = await fetch(runtime.base + '/api/auth/login', {
      method: 'POST',
      headers: { origin: loopback, 'content-type': 'application/json', 'x-rdo-request': '1' },
      body: JSON.stringify({ identifier: email, password: playerPassword })
    });
    assert.equal(login.status, 200);
    assert.equal((await login.json() as any).profile.id, accountId);
    await stop(runtime.child);

    async function checkDatabase() {
      const db = new PGlite(dir);
      try {
        const journal = await db.query('select version, applied_at from public.rdo_schema_migrations order by version');
        assert.deepEqual(journal.rows.map(row => (row as { version: string }).version), versions);
        const session = await db.query(
          `select expires_at > now() + interval '29 days' as renewed, expires_at <= absolute_expires_at as bounded
           from public.app_sessions where token_hash = $1`, [hash]
        );
        assert.deepEqual(session.rows, [{ renewed: true, bounded: true }]);
        return journal.rows;
      } finally {
        await db.close();
      }
    }

    const firstJournal = await checkDatabase();
    runtime = await start(dir, false);
    await checkExistingSession(runtime.base);
    await stop(runtime.child);
    assert.deepEqual(await checkDatabase(), firstJournal);
  } finally {
    try {
      if (runtime) await stop(runtime.child);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
});
