import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountRuntime } from './AccountRuntime';
import { createAccountRouter } from './AccountHttp';
import { seedInitialOwner } from './InitialOwnerSeed';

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
  process.env.NODE_ENV = 'production';
  process.env.RDO_TRUSTED_ORIGINS = 'https://1575991694216667146.discordsays.com';
  delete process.env.npm_lifecycle_event;
  process.argv.push('tsx', 'src/index.ts');
  const runtime = accountRuntime();
  try {
    assert.ok(runtime.store);
    assert.ok(runtime.db);
    await runtime.ready;
    await seedInitialOwner(runtime.db!);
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
