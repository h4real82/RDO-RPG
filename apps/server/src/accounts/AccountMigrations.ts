import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Database } from './AccountStore';

const migrationsDir = resolve(__dirname, '../../migrations');

export async function migrateAccounts(db: Database): Promise<void> {
  const versions = (await readdir(migrationsDir)).filter(name => /^\d{14}_.+\.sql$/.test(name)).sort();
  if (!versions.length) throw new Error('No account database migrations found.');
  const migrations = await Promise.all(versions.map(async version => ({
    version, sql: await readFile(resolve(migrationsDir, version), 'utf8'),
  })));

  await db.transaction(async tx => {
    await tx.query('select pg_advisory_xact_lock(295423631)');
    await tx.query(`create table if not exists public.rdo_schema_migrations (
      version text primary key,
      applied_at timestamptz not null default now()
    )`);
    const applied = new Set((await tx.query('select version from public.rdo_schema_migrations')).rows.map(row => row.version));
    for (const { version, sql } of migrations) {
      if (applied.has(version)) continue;
      await tx.query(sql);
      await tx.query('insert into public.rdo_schema_migrations(version) values($1)', [version]);
    }
  });
}
