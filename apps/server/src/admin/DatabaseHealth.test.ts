import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { accountRuntime } from '../accounts/AccountRuntime';
import { hashPassword } from '../accounts/ScryptAuth';
import { hashToken } from '../accounts/AccountHttp';
import { readDatabaseHealth, runDatabaseHygieneCleanup } from './DatabaseHealth';

test('DatabaseHealth inspects DB1-DB5 and runs audited hygiene cleanup', async () => {
  const prevDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'memory';
  const accounts = accountRuntime();
  if (prevDb === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = prevDb;

  const tempDir = await mkdtemp(join(tmpdir(), 'rdo69-dbhealth-'));
  try {
    await accounts.ready;
    const owner = await accounts.store!.registerNative({
      email: 'db-owner@example.test',
      displayName: 'DB Owner',
      passwordHash: await hashPassword(randomBytes(16).toString('hex')),
    });
    await accounts.db!.query('update public.player_profiles set is_owner=true where account_id=$1', [owner.id]);

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = hashToken('dashboard:' + rawToken);
    await accounts.db!.query(
      `insert into public.app_sessions (token_hash, account_id, provider_cipher, persistent, recovery, expires_at, absolute_expires_at)
       values ($1, $2, 'cipher', false, false, now() + interval '1 hour', now() + interval '1 hour')`,
      [tokenHash, owner.id]
    );
    await accounts.db!.query(
      `insert into public.app_sessions (token_hash, account_id, provider_cipher, persistent, recovery, expires_at, absolute_expires_at)
       values ($1, $2, 'cipher', false, false, now() - interval '1 hour', now() - interval '1 hour')`,
      [hashToken('expired-sess'), owner.id]
    );
    await accounts.db!.query(
      `insert into public.auth_tokens (token_hash, account_id, kind, expires_at)
       values ($1, $2, 'reset', now() - interval '1 hour')`,
      [hashToken('expired-tok'), owner.id]
    );
    await accounts.db!.query(
      `insert into public.pending_registrations (email_normalized, email, display_name, token_hash, token_expires_at, expires_at)
       values ('expired@example.test', 'expired@example.test', 'ExpUser', 'exp-hash', now() - interval '2 hours', now() - interval '1 hour')`
    );

    const prevEnvDb = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'memory';
    const snapNoBackup = await readDatabaseHealth({
      db: accounts.db!,
      pool: null,
    });
    if (prevEnvDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevEnvDb;

    assert.equal(snapNoBackup.engine.type, 'pglite');
    assert.equal(snapNoBackup.engine.mode, 'memory');
    assert.equal(snapNoBackup.engine.reachable, true);
    assert.equal(typeof snapNoBackup.engine.latencyMs, 'number');
    assert.equal(snapNoBackup.engine.storage.status, 'not_collected');
    assert.equal(snapNoBackup.migrations.status, 'ok');
    assert.ok(snapNoBackup.migrations.expectedCount >= 9);
    assert.equal(snapNoBackup.migrations.pendingVersions.length, 0);
    assert.ok(snapNoBackup.rls && snapNoBackup.rls.rlsEnabledCount > 0);
    assert.equal(snapNoBackup.backup.status, 'not_collected');
    assert.equal(snapNoBackup.hygiene?.expiredSessions, 1);
    assert.equal(snapNoBackup.hygiene?.expiredAuthTokens, 1);
    assert.equal(snapNoBackup.hygiene?.expiredPendingRegistrations, 1);

    const backupFile = join(tempDir, 'backup-status.json');
    await writeFile(backupFile, JSON.stringify({
      lastVerifiedAt: new Date(Date.now() - 120_000).toISOString(),
      archive: 'accounts-test.tar.gz',
      sha256: 'a'.repeat(64),
      targetStatus: 'synced_bx11',
    }));
    const snapWithBackup = await readDatabaseHealth({
      db: accounts.db!,
      pool: null,
      backupStatusFile: backupFile,
    });
    assert.equal(snapWithBackup.backup.status, 'ok');
    assert.equal(snapWithBackup.backup.archive, 'accounts-test.tar.gz');
    assert.equal(snapWithBackup.backup.targetStatus, 'synced_bx11');
    assert.ok((snapWithBackup.backup.ageSeconds ?? 0) >= 115);

    const snapBadBackup = await readDatabaseHealth({
      db: accounts.db!,
      pool: null,
      backupStatusFile: join(tempDir, 'missing.json'),
    });
    assert.equal(snapBadBackup.backup.status, 'unreachable');

    const cleanupRes = await runDatabaseHygieneCleanup(accounts.db!, {
      account_id: owner.id,
      hash: tokenHash,
      profile: owner,
    } as any);
    assert.equal(cleanupRes.deletedSessions, 1);
    assert.equal(cleanupRes.deletedAuthTokens, 1);
    assert.equal(cleanupRes.deletedPendingRegistrations, 1);
    assert.equal(cleanupRes.totalDeleted, 3);

    const audit = await accounts.db!.query(
      `select action, after_state from public.admin_audit_logs where actor_id=$1 and action='database_health:cleanup'`,
      [owner.id]
    );
    assert.equal(audit.rows.length, 1);
  } finally {
    await accounts.close?.();
    await rm(tempDir, { recursive: true, force: true });
  }
});
