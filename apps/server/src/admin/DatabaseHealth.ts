import { access, readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Pool } from 'pg';
import type { RequireSession } from '../accounts/AccountHttp';
import { AccountError, type Database } from '../accounts/AccountStore';

const DEFAULT_MIGRATIONS_DIR = resolve(__dirname, '../../migrations');
const CORE_TABLES = [
  'player_profiles',
  'app_sessions',
  'coin_entries',
  'mode_coin_entries',
  'admin_audit_logs',
  'game_saves',
  'mount_waste',
  'staging_invites',
  'pending_registrations',
] as const;

export interface DatabaseStorageSnapshot {
  status: 'ok' | 'not_collected' | 'unreachable';
  bytes: number | null;
  path: string | null;
  pgVersionFile: boolean | null;
  pgControlFile: boolean | null;
}

export interface DatabaseBackupSnapshot {
  status: 'ok' | 'not_collected' | 'unreachable';
  lastVerifiedAt: string | null;
  ageSeconds: number | null;
  archive: string | null;
  sha256: string | null;
  targetStatus: string | null;
}

export interface DatabaseHealthSnapshot {
  sampledAt: string;
  engine: {
    type: 'postgresql' | 'pglite';
    mode: 'pool' | 'directory' | 'memory';
    reachable: boolean;
    latencyMs: number | null;
    pool: {
      totalCount: number;
      idleCount: number;
      waitingCount: number;
    } | null;
    storage: DatabaseStorageSnapshot;
  };
  migrations: {
    status: 'ok' | 'drift' | 'unreachable';
    expectedCount: number;
    appliedCount: number;
    pendingVersions: string[];
    unexpectedVersions: string[];
    lastAppliedAt: string | null;
  };
  rls: {
    totalTables: number;
    rlsEnabledCount: number;
    rlsDisabledTables: string[];
  } | null;
  tables: Array<{ name: string; rowCount: number | null }>;
  backup: DatabaseBackupSnapshot;
  hygiene: {
    expiredSessions: number;
    expiredAuthTokens: number;
    expiredLeases: number;
    expiredPendingRegistrations: number;
    totalExpired: number;
  } | null;
}

export interface DatabaseHygieneCleanupResult {
  deletedSessions: number;
  deletedAuthTokens: number;
  deletedLeases: number;
  deletedPendingRegistrations: number;
  totalDeleted: number;
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function readDirectoryBytes(dirPath: string): Promise<number> {
  let total = 0;
  const entries = await readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += await readDirectoryBytes(fullPath);
    } else if (entry.isFile()) {
      const info = await stat(fullPath);
      total += info.size;
    }
  }
  return total;
}

async function readBackupStatus(backupStatusFile?: string): Promise<DatabaseBackupSnapshot> {
  const target = (backupStatusFile ?? process.env.RDO_BACKUP_STATUS_FILE ?? '').trim();
  if (!target) {
    return {
      status: 'not_collected',
      lastVerifiedAt: null,
      ageSeconds: null,
      archive: null,
      sha256: null,
      targetStatus: null,
    };
  }
  try {
    const raw = await readFile(target, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const rawTime = typeof parsed.lastVerifiedAt === 'string'
      ? parsed.lastVerifiedAt
      : typeof parsed.timestamp === 'string'
        ? parsed.timestamp
        : null;
    const parsedMs = rawTime ? Date.parse(rawTime) : Number.NaN;
    if (!rawTime || !Number.isFinite(parsedMs)) {
      throw new Error('invalid_backup_timestamp');
    }
    return {
      status: 'ok',
      lastVerifiedAt: new Date(parsedMs).toISOString(),
      ageSeconds: Math.max(0, Math.floor((Date.now() - parsedMs) / 1000)),
      archive: typeof parsed.archive === 'string' ? parsed.archive : null,
      sha256: typeof parsed.sha256 === 'string' ? parsed.sha256 : null,
      targetStatus: typeof parsed.targetStatus === 'string' ? parsed.targetStatus : null,
    };
  } catch {
    return {
      status: 'unreachable',
      lastVerifiedAt: null,
      ageSeconds: null,
      archive: null,
      sha256: null,
      targetStatus: null,
    };
  }
}

async function readStorageSnapshot(
  db: Database,
  pool: Pool | null,
  pgliteDataDir?: string,
): Promise<DatabaseStorageSnapshot> {
  if (pool) {
    try {
      const res = await db.query('select pg_database_size(current_database())::bigint as size_bytes');
      return {
        status: 'ok',
        bytes: Number(res.rows[0]?.size_bytes ?? 0),
        path: null,
        pgVersionFile: null,
        pgControlFile: null,
      };
    } catch {
      return {
        status: 'unreachable',
        bytes: null,
        path: null,
        pgVersionFile: null,
        pgControlFile: null,
      };
    }
  }
  const target = pgliteDataDir?.trim();
  if (!target || process.env.DATABASE_URL === 'memory') {
    return {
      status: 'not_collected',
      bytes: null,
      path: null,
      pgVersionFile: null,
      pgControlFile: null,
    };
  }
  try {
    const [bytes, pgVersionFile, pgControlFile] = await Promise.all([
      readDirectoryBytes(target),
      fileExists(join(target, 'PG_VERSION')),
      fileExists(join(target, 'global', 'pg_control')),
    ]);
    return {
      status: 'ok',
      bytes,
      path: target,
      pgVersionFile,
      pgControlFile,
    };
  } catch {
    return {
      status: 'unreachable',
      bytes: null,
      path: target,
      pgVersionFile: null,
      pgControlFile: null,
    };
  }
}

export async function readDatabaseHealth(options: {
  db: Database;
  pool: Pool | null;
  pgliteDataDir?: string;
  backupStatusFile?: string;
  migrationsDir?: string;
}): Promise<DatabaseHealthSnapshot> {
  const { db, pool, pgliteDataDir, backupStatusFile, migrationsDir = DEFAULT_MIGRATIONS_DIR } = options;
  const engineType = pool ? 'postgresql' : 'pglite';
  const engineMode = pool
    ? 'pool'
    : (!pgliteDataDir?.trim() || process.env.DATABASE_URL === 'memory' ? 'memory' : 'directory');

  let reachable = false;
  let latencyMs: number | null = null;
  const started = performance.now();
  try {
    await db.query('select 1');
    reachable = true;
    latencyMs = Number((performance.now() - started).toFixed(2));
  } catch {
    reachable = false;
    latencyMs = null;
  }

  const [storage, backup] = await Promise.all([
    reachable ? readStorageSnapshot(db, pool, pgliteDataDir) : Promise.resolve<DatabaseStorageSnapshot>({
      status: 'unreachable',
      bytes: null,
      path: engineMode === 'directory' ? (pgliteDataDir?.trim() ?? null) : null,
      pgVersionFile: null,
      pgControlFile: null,
    }),
    readBackupStatus(backupStatusFile),
  ]);

  let migrations: DatabaseHealthSnapshot['migrations'] = {
    status: 'unreachable',
    expectedCount: 0,
    appliedCount: 0,
    pendingVersions: [],
    unexpectedVersions: [],
    lastAppliedAt: null,
  };
  let rls: DatabaseHealthSnapshot['rls'] = null;
  let tables: DatabaseHealthSnapshot['tables'] = CORE_TABLES.map((name) => ({ name, rowCount: null }));
  let hygiene: DatabaseHealthSnapshot['hygiene'] = null;

  if (reachable) {
    try {
      const expectedVersions = (await readdir(migrationsDir))
        .filter((name) => /^\d{14}_.+\.sql$/.test(name))
        .sort();
      const appliedRes = await db.query(
        'select version, applied_at from public.rdo_schema_migrations order by version'
      );
      const appliedSet = new Set(appliedRes.rows.map((r) => String(r.version)));
      const expectedSet = new Set(expectedVersions);
      const pendingVersions = expectedVersions.filter((v) => !appliedSet.has(v));
      const unexpectedVersions = appliedRes.rows
        .map((r) => String(r.version))
        .filter((v) => !expectedSet.has(v));
      const timestamps = appliedRes.rows
        .map((r) => (r.applied_at ? Date.parse(String(r.applied_at)) : Number.NaN))
        .filter((ms) => Number.isFinite(ms));
      const lastAppliedAt = timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;
      migrations = {
        status: pendingVersions.length === 0 && expectedVersions.length > 0 ? 'ok' : 'drift',
        expectedCount: expectedVersions.length,
        appliedCount: appliedRes.rows.length,
        pendingVersions,
        unexpectedVersions,
        lastAppliedAt,
      };
    } catch {
      migrations.status = 'unreachable';
    }

    try {
      const rlsRes = await db.query(`
        select c.relname as table_name, c.relrowsecurity as rls_enabled
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
        order by c.relname
      `);
      const rlsDisabledTables = rlsRes.rows
        .filter((row) => !row.rls_enabled)
        .map((row) => String(row.table_name));
      rls = {
        totalTables: rlsRes.rows.length,
        rlsEnabledCount: rlsRes.rows.length - rlsDisabledTables.length,
        rlsDisabledTables,
      };
    } catch {
      rls = null;
    }

    tables = await Promise.all(
      CORE_TABLES.map(async (tableName) => {
        try {
          const res = await db.query(`select count(*)::bigint as cnt from public."${tableName}"`);
          return { name: tableName, rowCount: Number(res.rows[0]?.cnt ?? 0) };
        } catch {
          return { name: tableName, rowCount: null };
        }
      })
    );

    try {
      const [sessRes, tokenRes, leaseRes, regRes] = await Promise.all([
        db.query('select count(*)::bigint as cnt from public.app_sessions where expires_at <= now() or absolute_expires_at <= now()'),
        db.query('select count(*)::bigint as cnt from public.auth_tokens where expires_at <= now()'),
        db.query('select count(*)::bigint as cnt from public.gameplay_leases where expires_at <= now()'),
        db.query('select count(*)::bigint as cnt from public.pending_registrations where expires_at <= now()'),
      ]);
      const expiredSessions = Number(sessRes.rows[0]?.cnt ?? 0);
      const expiredAuthTokens = Number(tokenRes.rows[0]?.cnt ?? 0);
      const expiredLeases = Number(leaseRes.rows[0]?.cnt ?? 0);
      const expiredPendingRegistrations = Number(regRes.rows[0]?.cnt ?? 0);
      hygiene = {
        expiredSessions,
        expiredAuthTokens,
        expiredLeases,
        expiredPendingRegistrations,
        totalExpired: expiredSessions + expiredAuthTokens + expiredLeases + expiredPendingRegistrations,
      };
    } catch {
      hygiene = null;
    }
  }

  return {
    sampledAt: new Date().toISOString(),
    engine: {
      type: engineType,
      mode: engineMode,
      reachable,
      latencyMs,
      pool: pool
        ? {
            totalCount: pool.totalCount,
            idleCount: pool.idleCount,
            waitingCount: pool.waitingCount,
          }
        : null,
      storage,
    },
    migrations,
    rls,
    tables,
    backup,
    hygiene,
  };
}

export async function runDatabaseHygieneCleanup(
  db: Database,
  actor: Awaited<ReturnType<RequireSession>>,
): Promise<DatabaseHygieneCleanupResult> {
  return db.transaction(async (tx) => {
    const { rows: actorRows } = await tx.query(
      'select is_owner, is_banned from public.player_profiles where account_id=$1 for update',
      [actor.account_id]
    );
    if (!actorRows[0]?.is_owner || actorRows[0].is_banned) {
      throw new AccountError('owner_required', 403);
    }
    const session = await tx.query(
      `select token_hash from public.app_sessions
       where token_hash=$1 and account_id=$2 and not recovery
         and expires_at>now() and absolute_expires_at>now()
       for update`,
      [actor.hash, actor.account_id]
    );
    if (!session.rows.length) {
      throw new AccountError('sign_in_required', 401);
    }

    const [delSessions, delTokens, delLeases, delPending] = await Promise.all([
      tx.query('delete from public.app_sessions where expires_at <= now() or absolute_expires_at <= now() returning token_hash'),
      tx.query('delete from public.auth_tokens where expires_at <= now() returning token_hash'),
      tx.query('delete from public.gameplay_leases where expires_at <= now() returning account_id'),
      tx.query('delete from public.pending_registrations where expires_at <= now() returning email_normalized'),
    ]);

    const result: DatabaseHygieneCleanupResult = {
      deletedSessions: delSessions.rows.length,
      deletedAuthTokens: delTokens.rows.length,
      deletedLeases: delLeases.rows.length,
      deletedPendingRegistrations: delPending.rows.length,
      totalDeleted:
        delSessions.rows.length
        + delTokens.rows.length
        + delLeases.rows.length
        + delPending.rows.length,
    };

    await tx.query(
      `insert into public.admin_audit_logs (actor_id, tool_source, action, after_state)
       values ($1, 'dashboard', 'database_health:cleanup', $2::jsonb)`,
      [actor.account_id, JSON.stringify(result)]
    );

    return result;
  });
}
