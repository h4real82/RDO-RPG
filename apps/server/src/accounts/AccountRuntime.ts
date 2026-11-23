import { mkdirSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { Pool } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { AccountStore, type Database } from './AccountStore';
import { createAccountRouter } from './AccountHttp';
import { seedDevUsers } from './DevSeed';

export interface AccountRuntimeResult {
  store?: AccountStore;
  db?: Database;
  pool: Pool | null;
  router: any;
  requireSession: (req: any, allowRecovery?: boolean) => Promise<any>;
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

export function accountRuntime(options?: { devMode?: boolean; dataDir?: string }): AccountRuntimeResult {
  const origin = process.env.PUBLIC_ORIGIN ?? 'http://127.0.0.1:4180';
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const encryptionKey = Buffer.from(process.env.ACCOUNT_SESSION_KEY ?? '', 'base64');

  const rawDbUrl = process.env.DATABASE_URL;
  const dbUrl = rawDbUrl?.trim() ?? '';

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
  } else {
    // If not connecting to postgres://, check if we should run embedded PGlite:
    // PGlite is activated if:
    // 1) devMode option is set
    // 2) DATABASE_URL explicitly says 'pglite' or 'memory'
    // 3) Or running in dev mode / tsx (unless DATABASE_URL is explicitly set to '' in a test of unconfigured server)
    const isTsxOrDev = process.argv.some(a => a.includes('tsx') || a.includes('src/index.ts')) || process.env.npm_lifecycle_event === 'dev';
    const isExplicitUnconfigured = rawDbUrl === '' && !isTsxOrDev && !options?.devMode;

    if (!isExplicitUnconfigured && (options?.devMode || dbUrl === 'pglite' || dbUrl === 'memory' || isTsxOrDev || process.env.NODE_ENV === 'development')) {
      try {
        if (dbUrl === 'memory' || options?.dataDir === 'memory') {
          const pglite = new PGlite({ extensions: { pgcrypto } });
          db = wrapPglite(pglite);
        } else {
          let dataDir = options?.dataDir ?? process.env.PGLITE_DATA_DIR;
          const repoRoot = resolve(__dirname, '../../../..');
          // Keep the embedded dev database separate from PostgreSQL data and any
          // other local PGlite runtime using the legacy shared path.
          if (!dataDir) dataDir = resolve(repoRoot, 'data/runtime/pglite-dev');
          else if (!isAbsolute(dataDir)) dataDir = resolve(repoRoot, dataDir);
          mkdirSync(dataDir, { recursive: true });
          const pglite = new PGlite(dataDir, { extensions: { pgcrypto } });
          db = wrapPglite(pglite);
        }
      } catch (err) {
        console.error('[RDO-RPG Server] Failed to initialize embedded PGlite database:', err);
      }
    }
  }

  let ready: Promise<void> = Promise.resolve();
  if (db && (options?.devMode || dbUrl === 'pglite' || dbUrl === 'memory' || process.argv.some(a => a.includes('tsx') || a.includes('src/index.ts')))) {
    // Serialize schema and seed writes on the single embedded PGlite instance.
    ready = seedDevUsers(db).catch(err => {
      console.error('[RDO-RPG Server] Failed to seed dev users in PGlite:', err);
      throw err;
    });
  }

  const store = db ? new AccountStore(db) : undefined;
  const router = createAccountRouter({
    origin,
    supabaseUrl: url,
    publishableKey,
    encryptionKey,
    store,
    discordClientId: process.env.DISCORD_CLIENT_ID ?? process.env.VITE_DISCORD_CLIENT_ID,
    discordSecret: process.env.DISCORD_CLIENT_SECRET
  });

  return {
    store,
    db,
    pool,
    router,
    requireSession: (router as any).requireSession,
    ready,
    close: async () => {
      if (pool) await pool.end();
      if (db && 'close' in db && typeof (db as any).close === 'function') {
        await (db as any).close();
      }
    }
  };
}
