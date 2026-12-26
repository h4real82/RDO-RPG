import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountRuntime } from './AccountRuntime';
import { createAccountRouter } from './AccountHttp';
import express from 'express';

test('production PGlite owner login, bootstrap mismatch and explicit recovery over HTTP', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'rdo-owner-runtime-test-'));
  const origin = 'https://alpha.example.test';
  const originalPassword = ` ${randomBytes(24).toString('base64url')}$ `;
  const recoveryPassword = randomBytes(24).toString('base64url');
  const env = {
    NODE_ENV: 'production',
    DATABASE_URL: 'pglite',
    PGLITE_DATA_DIR: dir,
    PUBLIC_ORIGIN: origin,
    ACCOUNT_SESSION_KEY: randomBytes(32).toString('base64'),
    RDO_INITIAL_OWNER_PASSWORD: originalPassword,
  };
  const previous = Object.entries(env).map(([name]) => [name, process.env[name]] as const);
  Object.assign(process.env, env);
  t.after(async () => {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(dir, { recursive: true, force: true });
  });

  async function checkRuntime(
    check: (base: string) => Promise<void>,
    options?: Parameters<typeof accountRuntime>[0]
  ) {
    const runtime = accountRuntime(options);
    try {
      await runtime.ready;
      const app = express();
      app.use(express.json());
      app.use('/api', runtime.router);
      const server = app.listen(0, '127.0.0.1');
      try {
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        await check(`http://127.0.0.1:${address.port}`);
      } finally {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    } finally {
      await runtime.close?.();
    }
  }

  async function login(base: string, identifier: string, password: string, expected = 200) {
    const response = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'x-rdo-request': '1' },
      body: JSON.stringify({ identifier, password, remember: false }),
    });
    const result = await response.json() as { error?: string; profile: { id: string; isOwner: boolean } };
    assert.equal(response.status, expected, result.error);
    if (expected === 200) assert.equal(result.profile.isOwner, true);
    else assert.equal(result.error, 'invalid_credentials');
    return { result, cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  }

  const email = 'h4real82@gmail.com';
  const username = 'h4real82';
  let ownerId: string;
  let previousCookie: string;
  await checkRuntime(async base => {
    const byEmail = await login(base, email, originalPassword);
    ownerId = byEmail.result.profile.id;
    assert.ok(byEmail.cookie);
    previousCookie = byEmail.cookie;
    assert.equal((await login(base, username, originalPassword)).result.profile.id, ownerId);
  });

  process.env.RDO_INITIAL_OWNER_PASSWORD = recoveryPassword;
  const warn = t.mock.method(console, 'warn');
  await checkRuntime(async base => {
    for (const identifier of [email, username]) {
      await login(base, identifier, recoveryPassword, 401);
      assert.equal((await login(base, identifier, originalPassword)).result.profile.id, ownerId);
    }
  });
  assert.ok(warn.mock.calls.some(call => String(call.arguments[0]).includes('differs from the stored password')));

  await checkRuntime(async base => {
    await login(base, email, originalPassword, 401);
    for (const identifier of [email, username]) {
      assert.equal((await login(base, identifier, recoveryPassword)).result.profile.id, ownerId);
    }
    const previousSession = await fetch(base + '/api/me', { headers: { cookie: previousCookie } });
    assert.equal(previousSession.status, 401);
    await previousSession.body?.cancel();
  }, { resetInitialOwnerPassword: true });
});

test('development runtime defaults to durable PGlite and seeds the configured owner', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rdo-runtime-test-'));
  const previous = {
    databaseUrl: process.env.DATABASE_URL,
    dataDir: process.env.PGLITE_DATA_DIR,
    nodeEnv: process.env.NODE_ENV,
    lifecycle: process.env.npm_lifecycle_event,
    trustedOrigins: process.env.RDO_TRUSTED_ORIGINS,
  };
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DATA_DIR = dir;
  process.env.NODE_ENV = 'development';
  process.env.RDO_TRUSTED_ORIGINS = 'https://1575991694216667146.discordsays.com';
  delete process.env.npm_lifecycle_event;
  process.argv.push('tsx', 'src/index.ts');
  const runtime = accountRuntime();
  try {
    assert.ok(runtime.store);
    assert.ok(runtime.db);
    await runtime.ready;
    const schema = await runtime.db.query(`
      select
        to_regclass('public.idx_admin_assets_tags') is not null as admin_index,
        (select relrowsecurity from pg_class where oid = 'public.user_credentials'::regclass) as auth_rls,
        to_regclass('public.session_profiles') is not null as session_profiles,
        to_regclass('public.mount_waste') is not null as mount_waste
    `);
    assert.deepEqual(schema.rows, [{ admin_index: true, auth_rls: true, session_profiles: true, mount_waste: true }]);
    const credentials = await runtime.store!.findCredentials('h4real82');
    assert.ok(credentials);
    assert.equal(credentials.email, 'h4real82@gmail.com');
    process.env.NODE_ENV = 'production';
    const router = createAccountRouter({origin:'http://localhost:4180',store:runtime.store!,encryptionKey:Buffer.alloc(32,9)});
    const { createServer } = await import('node:http');
    const { default: express } = await import('express');
    const app=express();app.use(express.json());app.use('/api',router);
    const server=createServer(app);await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    try {
      const response=await fetch(`http://127.0.0.1:${(server.address() as any).port}/api/auth/login`,{method:'POST',headers:{origin:'http://localhost:4180','content-type':'application/json','x-rdo-request':'1'},body:JSON.stringify({identifier:'h4real82',password:'1234'})});
      assert.equal(response.status,200);
      const localCookie=response.headers.get('set-cookie')??'';
      assert.match(localCookie,/SameSite=Lax/i);
      assert.doesNotMatch(localCookie,/Partitioned/i);
      const result=await response.json() as any;assert.equal(result.user.username,'h4real82');assert.equal(result.user.isOwner,true);

      const activityLogin=await fetch(`http://127.0.0.1:${(server.address() as any).port}/api/auth/login`,{method:'POST',headers:{origin:'https://1575991694216667146.discordsays.com','content-type':'application/json','x-rdo-request':'1'},body:JSON.stringify({identifier:'h4real82',password:'1234'})});
      assert.equal(activityLogin.status,200);
      const activityCookie=activityLogin.headers.get('set-cookie')??'';
      assert.match(activityCookie,/SameSite=None/i);
      assert.match(activityCookie,/Secure/i);
      assert.match(activityCookie,/Partitioned/i);
      const sessionCookie=activityCookie.split(';',1)[0];
      const activityMe=await fetch(`http://127.0.0.1:${(server.address() as any).port}/api/me`,{headers:{origin:'https://1575991694216667146.discordsays.com',cookie:sessionCookie}});
      assert.equal(activityMe.status,200);
      const activityProfiles=await fetch(`http://127.0.0.1:${(server.address() as any).port}/api/session-profiles`,{headers:{origin:'https://1575991694216667146.discordsays.com',cookie:sessionCookie}});
      assert.equal(activityProfiles.status,200);
    } finally { await new Promise<void>(resolve=>server.close(()=>resolve())); }
  } finally {
    await runtime.close?.();
    await rm(dir, { recursive: true, force: true });
    for(const arg of ['src/index.ts','tsx']){const index=process.argv.lastIndexOf(arg);if(index>=0)process.argv.splice(index,1);}
    if (previous.databaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous.databaseUrl;
    if (previous.dataDir === undefined) delete process.env.PGLITE_DATA_DIR; else process.env.PGLITE_DATA_DIR = previous.dataDir;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous.nodeEnv;
    if (previous.lifecycle === undefined) delete process.env.npm_lifecycle_event; else process.env.npm_lifecycle_event = previous.lifecycle;
    if (previous.trustedOrigins === undefined) delete process.env.RDO_TRUSTED_ORIGINS; else process.env.RDO_TRUSTED_ORIGINS = previous.trustedOrigins;
  }
});
