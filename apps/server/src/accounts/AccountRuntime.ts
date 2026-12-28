import { mkdirSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { AccountStore, type Database } from './AccountStore';
import { createAccountRouter, type RequireSession } from './AccountHttp';
import { seedDevUsers } from './DevSeed';
import { seedInitialOwner } from './InitialOwnerSeed';
import { migrateAccounts } from './AccountMigrations';
import { SessionStore } from './SessionStore';
import { createAccountMail } from './AccountMail';
import { createRegistrationChallenge } from './AuthPolicy';

export interface AccountRuntimeResult {
  store?: AccountStore;
  db?: Database;
  pool: Pool | null;
  router: ReturnType<typeof createAccountRouter>;
  requireSession: RequireSession;
  createDashboardRouter: (origin: string) => ReturnType<typeof createAccountRouter>;
  ready: Promise<void>;
  close?: () => Promise<void>;
}

function wrapPglite(pglite: PGlite): Database & { close: () => Promise<void> } {
  return {
    query: async (text: string, values?: unknown[]) => {
      if (!values || (values as unknown[]).length === 0) {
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
            if (!values || (values as unknown[]).length === 0) {
              const res = await tx.exec(text);
              const last = Array.isArray(res) ? res[res.length - 1] : res;
              return { rows: last?.rows ?? [] };
            }
            const res = await tx.query(text, (values ?? []) as any[]);
            return { rows: res.rows };
          }
        });
      });
    },
    close: async () => {
      await pglite.close();
    }
  };
}

export function accountRuntime(options?: {
  devMode?: boolean;
  dataDir?: string;
  resetInitialOwnerPassword?: boolean;
}): AccountRuntimeResult {
  const origin = process.env.PUBLIC_ORIGIN ?? 'http://127.0.0.1:4180';
  const encryptionKey = Buffer.from(process.env.ACCOUNT_SESSION_KEY ?? '', 'base64');

  const dbUrl = process.env.DATABASE_URL?.trim() ?? '';
  const production = process.env.NODE_ENV === 'production';
  const ownerPassword = process.env.RDO_INITIAL_OWNER_PASSWORD || undefined;
  const isDev = !production && (options?.devMode || process.env.NODE_ENV === 'development'
    || process.argv.some(arg => arg.includes('tsx') || arg.includes('src/index.ts'))
    || process.env.npm_lifecycle_event === 'dev');

  if (options?.resetInitialOwnerPassword) {
    const dataDir = options.dataDir ?? process.env.PGLITE_DATA_DIR?.trim();
    if (!production || dbUrl !== 'pglite' || !ownerPassword || !dataDir || !isAbsolute(dataDir)) {
      throw new Error('Initial owner password recovery requires production PGlite, an absolute data directory and RDO_INITIAL_OWNER_PASSWORD.');
    }
  }

  let db: Database | undefined;
  let pool: Pool | null = null;

  if (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://')) {
    pool = new Pool({
      connectionString: dbUrl,
      max: 5,
      connectionTimeoutMillis: 5000,
      statement_timeout: 10000
    });
    pool.on('error', () => {
      try {
        console.error('Account database connection unavailable.');
      } catch {}
    });
    db = {
      query: (sql, values) => pool!.query(sql, values),
      transaction: async (run) => {
        const connection = await pool!.connect();
        try {
          await connection.query('begin');
          const result = await run({ query: (sql, values) => connection.query(sql, values) });
          await connection.query('commit');
          return result;
        } catch (error) {
          try { await connection.query('rollback'); } catch {}
          throw error;
        } finally {
          try { connection.release(); } catch {}
        }
      }
    };
  } else if (dbUrl === 'pglite' || dbUrl === 'memory' || (!dbUrl && isDev)) {
    if (dbUrl === 'memory' || options?.dataDir === 'memory') {
      db = wrapPglite(new PGlite({ extensions: { pgcrypto } }));
    } else {
      const repoRoot = resolve(__dirname, '../../../..');
      const configuredDir = options?.dataDir ?? process.env.PGLITE_DATA_DIR?.trim();
      const dataDir = configuredDir
        ? (isAbsolute(configuredDir) ? configuredDir : resolve(repoRoot, configuredDir))
        : resolve(repoRoot, 'data/runtime/pglite-accounts');
      mkdirSync(dataDir, { recursive: true });
      db = wrapPglite(new PGlite(dataDir, { extensions: { pgcrypto } }));
    }
  }

  const ready = (async () => {
    if (!db && dbUrl) throw new Error('DATABASE_URL must select pglite, memory, or a PostgreSQL connection.');
    if (process.env.ACCOUNT_SESSION_KEY && encryptionKey.length !== 32) {
      throw new Error('ACCOUNT_SESSION_KEY must decode to 32 bytes.');
    }
    if (ownerPassword && (ownerPassword.length < 12 || ownerPassword.length > 128)) {
      throw new Error('RDO_INITIAL_OWNER_PASSWORD must have 12 to 128 characters.');
    }
    if (!db) return;
    await migrateAccounts(db);
    if (options?.resetInitialOwnerPassword) {
      await seedInitialOwner(db, ownerPassword, 'reset-existing-password');
      return;
    }
    if (isDev && !pool) await seedDevUsers(db);
    if (ownerPassword || (isDev && !pool)) {
      const owner = await seedInitialOwner(db, ownerPassword, ownerPassword ? 'check-existing-password' : 'seed');
      if (owner.passwordMatches === false) {
        console.warn('[RDO-RPG Server] Initial owner already exists. RDO_INITIAL_OWNER_PASSWORD differs from the stored password and was not applied.');
      }
    }
    await new SessionStore(db).seedInitialProfile();
    console.log('[RDO-RPG Server] Account schema ready (' + (pool ? 'PostgreSQL' : 'PGlite') + ').');
  })();

  const store = db ? new AccountStore(db) : undefined;
  const emailVerification = process.env.RDO_EMAIL_AUTH_REQUIRED === '1';
  const challengeRequired = process.env.RDO_TURNSTILE_REQUIRED === '1';
  const discordClientId = process.env.DISCORD_CLIENT_ID?.trim() || process.env.VITE_DISCORD_CLIENT_ID?.trim();
  const cleanup = emailVerification && store ? setInterval(() => {
    void store.cleanExpiredAuth().catch(() => console.warn('[AccountMail] Expired token cleanup failed.'));
  }, 15 * 60_000).unref() : undefined;
  const router = createAccountRouter({
    origin,
    encryptionKey,
    store,
    emailVerification,
    sendMail: emailVerification ? createAccountMail(origin) : undefined,
    challengeRequired,
    registrationChallenge: challengeRequired ? createRegistrationChallenge(origin) : undefined,
    discordClientId,
    discordSessions: Boolean(discordClientId && /^\d{15,22}$/.test(discordClientId)
      && process.env.DISCORD_CLIENT_SECRET && process.env.DISCORD_BOT_TOKEN),
    discordSecret: process.env.DISCORD_CLIENT_SECRET
  });

  return {
    store,
    db,
    pool,
    router,
    requireSession: router.requireSession,
    createDashboardRouter: (ownerOrigin: string) => createAccountRouter({
      origin: ownerOrigin, encryptionKey, store, dashboardSession: true,
    }),
    ready,
    close: async () => {
      if (cleanup) clearInterval(cleanup);
      if (pool) await pool.end();
      if (db && 'close' in db && typeof (db as any).close === 'function') {
        await (db as any).close();
      }
    }
  };
}
