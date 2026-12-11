import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import express from 'express';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { AccountStore, type Database } from './AccountStore';
import { createAccountRouter } from './AccountHttp';
import { migrateAccounts } from './AccountMigrations';
import { seedInitialOwner, INITIAL_OWNER_CONFIG } from './InitialOwnerSeed';
import { verifyPassword } from './ScryptAuth';

function wrap(pglite: PGlite): Database {
  return {
    query: async (text: string, values?: unknown[]) => {
      if (!values || values.length === 0) {
        const res = await pglite.exec(text);
        const last = Array.isArray(res) ? res[res.length - 1] : res;
        return { rows: last?.rows ?? [] };
      }
      const res = await pglite.query(text, (values ?? []) as any[]);
      return { rows: res.rows };
    },
    transaction: async <T>(run: (tx: any) => Promise<T>): Promise<T> => {
      return pglite.transaction(async (tx) => {
        return run({
          query: async (text: string, values?: unknown[]) => {
            if (!values || values.length === 0) {
              const res = await tx.exec(text);
              const last = Array.isArray(res) ? res[res.length - 1] : res;
              return { rows: last?.rows ?? [] };
            }
            const res = await tx.query(text, (values ?? []) as any[]);
            return { rows: res.rows };
          }
        });
      });
    }
  };
}

test('initial owner seeds h4real82 and allows login with username and email', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rdo-seed-test-'));
  const pglite = new PGlite(dir, { extensions: { pgcrypto } });
  const db = wrap(pglite);
  const store = new AccountStore(db);

  const app = express();
  app.use(express.json());
  const router = createAccountRouter({
    origin: 'http://localhost:4180',
    store,
    encryptionKey: Buffer.alloc(32, 9)
  });
  app.use('/api', router);
  const server = createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}/api`;
  const headers = {
    origin: 'http://localhost:4180',
    'content-type': 'application/json',
    'x-rdo-request': '1'
  };

  try {
    // 1. Initial seed
    await migrateAccounts(db);
    const seedRes = await seedInitialOwner(db);
    assert.equal(seedRes.seeded, true);
    assert.equal(INITIAL_OWNER_CONFIG.username, 'h4real82');
    assert.equal(INITIAL_OWNER_CONFIG.email, 'h4real82@gmail.com');

    // Verify database entries
    const profile = await store.profile(seedRes.accountId);
    assert.equal(profile.displayName, 'h4real82');
    assert.equal(profile.role, 'admin');
    assert.equal(profile.isOwner, true);

    const cred = await store.findCredentials('h4real82');
    assert.ok(cred);
    assert.equal(cred.email, 'h4real82@gmail.com');
    assert.equal(cred.display_name, 'h4real82');
    assert.equal(await verifyPassword('1234', cred.password_hash), true);

    // 2. Login via username "h4real82"
    const loginUser = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82', password: '1234' })
    });
    assert.equal(loginUser.status, 200);
    const userRes = await loginUser.json() as any;
    assert.equal(userRes.user.username, 'h4real82');
    assert.equal(userRes.user.role, 'ADMIN');
    assert.equal(userRes.user.isOwner, true);

    // 3. Login via email "h4real82@gmail.com"
    const loginEmail = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82@gmail.com', password: '1234' })
    });
    assert.equal(loginEmail.status, 200);

    // 4. Case-insensitive login
    const loginCase = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'H4Real82', password: '1234' })
    });
    assert.equal(loginCase.status, 200);

    // Wrong password fails
    const loginWrong = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82', password: 'wrong' })
    });
    assert.equal(loginWrong.status, 401);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    await pglite.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('password update persists across server restart and initial owner seed never overwrites it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rdo-seed-persist-'));
  let pglite = new PGlite(dir, { extensions: { pgcrypto } });
  let db = wrap(pglite);
  let store = new AccountStore(db);

  let app = express();
  app.use(express.json());
  let router = createAccountRouter({
    origin: 'http://localhost:4180',
    store,
    encryptionKey: Buffer.alloc(32, 9)
  });
  app.use('/api', router);
  let server = createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  let port = (server.address() as any).port;
  let baseUrl = `http://127.0.0.1:${port}/api`;
  const headers = {
    origin: 'http://localhost:4180',
    'content-type': 'application/json',
    'x-rdo-request': '1'
  };

  try {
    await migrateAccounts(db);
    await seedInitialOwner(db);

    // Login to get session cookie
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82', password: '1234' })
    });
    assert.equal(loginRes.status, 200);
    const cookieHeader = loginRes.headers.get('set-cookie');
    assert.ok(cookieHeader);
    const sessionCookie = cookieHeader.split(';')[0];

    // Change password via /auth/password-update
    const changeRes = await fetch(`${baseUrl}/auth/password-update`, {
      method: 'POST',
      headers: { ...headers, cookie: sessionCookie },
      body: JSON.stringify({ currentPassword: '1234', password: 'NewSecurePassword2026!' })
    });
    assert.equal(changeRes.status, 200);

    // Old password '1234' must now fail
    const loginOld = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82', password: '1234' })
    });
    assert.equal(loginOld.status, 401);

    // New password succeeds with username and email
    const loginNewUser = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82', password: 'NewSecurePassword2026!' })
    });
    assert.equal(loginNewUser.status, 200);

    const loginNewEmail = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82@gmail.com', password: 'NewSecurePassword2026!' })
    });
    assert.equal(loginNewEmail.status, 200);

    // Shut down server and database
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    await pglite.close();

    // ==========================================
    // SIMULATE SERVER RESTART ON SAME DATA DIR
    // ==========================================
    pglite = new PGlite(dir, { extensions: { pgcrypto } });
    db = wrap(pglite);
    store = new AccountStore(db);

    // Run seedInitialOwner on restart
    const restartSeed = await seedInitialOwner(db);
    assert.equal(restartSeed.seeded, false, 'Existing owner must not be re-created');

    // Start new server instance
    app = express();
    app.use(express.json());
    router = createAccountRouter({
      origin: 'http://localhost:4180',
      store,
      encryptionKey: Buffer.alloc(32, 9)
    });
    app.use('/api', router);
    server = createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as any).port;
    baseUrl = `http://127.0.0.1:${port}/api`;

    // CRITICAL CHECK: Old password '1234' MUST STILL FAIL after restart
    const loginAfterRestartOld = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82', password: '1234' })
    });
    assert.equal(loginAfterRestartOld.status, 401, 'Old default password 1234 must NOT be restored on restart');

    // CRITICAL CHECK: New password MUST PERSIST across restart
    const loginAfterRestartNew = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82', password: 'NewSecurePassword2026!' })
    });
    assert.equal(loginAfterRestartNew.status, 200, 'New password must survive server restart and re-seed');

    // Email login also works with new password after restart
    const loginAfterRestartEmail = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifier: 'h4real82@gmail.com', password: 'NewSecurePassword2026!' })
    });
    assert.equal(loginAfterRestartEmail.status, 200);

  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    await pglite.close();
    await rm(dir, { recursive: true, force: true });
  }
});
