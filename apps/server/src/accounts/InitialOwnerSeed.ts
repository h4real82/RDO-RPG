import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashPassword } from './ScryptAuth';
import type { Database, Db } from './AccountStore';
import { ensureSessionSchema, SessionStore } from './SessionStore';

export const INITIAL_OWNER_CONFIG = {
  email: 'h4real82@gmail.com',
  username: 'h4real82',
  password: '1234',
  role: 'admin',
  isOwner: true
} as const;

export interface SeedResult {
  seeded: boolean;
  accountId: string;
}

/**
 * Ensures all required auth, economy, inventory and admin tables exist in PostgreSQL.
 * Completely idempotent and resilient against unmigrated databases.
 */
export async function ensureDatabaseSchema(db: Database): Promise<void> {
  const adminMigration = await readFile(resolve(__dirname, '../../migrations/20261118220000_admin_sys_rbac_and_management.sql'), 'utf8');
  await db.transaction(async tx => {
    await tx.query('select pg_advisory_xact_lock(295423631)');
    await ensureBaseSchema(tx);
    await tx.query(adminMigration);
    await ensureSessionSchema(tx);
  });
}

async function ensureBaseSchema(db: Db): Promise<void> {
  // 1. player_profiles
  await db.query(`
    create table if not exists public.player_profiles (
      account_id uuid primary key default gen_random_uuid(),
      auth_user_id text unique,
      display_name text not null,
      discord_id text,
      discord_name text,
      discord_avatar text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
  `);

  await db.query(`
    do $$ begin
      alter table public.player_profiles add column if not exists discord_id text;
      alter table public.player_profiles add column if not exists discord_name text;
      alter table public.player_profiles add column if not exists discord_avatar text;
    exception when others then null; end $$;
  `);

  await db.query(`
    create unique index if not exists player_profiles_discord_id_uidx
      on public.player_profiles(discord_id)
      where discord_id is not null;
  `);

  // 2. characters
  await db.query(`
    create table if not exists public.characters (
      id uuid primary key default gen_random_uuid(),
      account_id uuid not null unique references public.player_profiles(account_id) on delete cascade,
      username text not null,
      created_at timestamptz not null default now()
    );
  `);

  // 3. coin_accounts
  await db.query(`
    create table if not exists public.coin_accounts (
      account_id uuid primary key references public.player_profiles(account_id) on delete cascade,
      balance bigint not null default 0
    );
  `);

  // 4. coin_entries
  await db.query(`
    create table if not exists public.coin_entries (
      id uuid primary key default gen_random_uuid(),
      account_id uuid not null references public.player_profiles(account_id) on delete cascade,
      event_id text not null,
      amount bigint not null,
      reason text not null,
      created_at timestamptz not null default now()
    );
  `);

  // 5. account_events
  await db.query(`
    create table if not exists public.account_events (
      id uuid primary key default gen_random_uuid(),
      account_id uuid not null references public.player_profiles(account_id) on delete cascade,
      event_id text not null,
      payload jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now()
    );
  `);

  // 6. inventory_items
  await db.query(`
    create table if not exists public.inventory_items (
      id uuid primary key default gen_random_uuid(),
      character_id uuid not null references public.characters(id) on delete cascade,
      item_id text not null,
      quantity int not null,
      slot_index int not null
    );
  `);

  // 7. app_sessions
  await db.query(`
    create table if not exists public.app_sessions (
      token_hash text primary key,
      account_id uuid not null references public.player_profiles(account_id) on delete cascade,
      provider_cipher text not null,
      persistent boolean not null default false,
      expires_at timestamptz not null,
      absolute_expires_at timestamptz not null,
      recovery boolean not null default false,
      last_seen_at timestamptz not null default now(),
      created_at timestamptz not null default now()
    );
  `);

  // 8. gameplay_leases
  await db.query(`
    create table if not exists public.gameplay_leases (
      account_id uuid primary key references public.player_profiles(account_id) on delete cascade,
      session_id text not null,
      fence bigint not null default 1,
      checkpoint jsonb,
      expires_at timestamptz not null
    );
  `);
  await db.query(`
    do $$ begin
      alter table public.gameplay_leases add column if not exists fence bigint not null default 1;
    exception when others then null; end $$;
  `);

  // 9. Editor Tables (H4R-M4..M6)
  await db.query(`
    create table if not exists public.editor_assignments (
      id uuid primary key default gen_random_uuid(),
      account_id uuid not null references public.player_profiles(account_id) on delete cascade,
      role text not null check (role in ('guest', 'decorator', 'modeler', 'application_admin', 'owner', 'server_admin')),
      target_id text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      constraint editor_assignments_unique unique (account_id, role, target_id)
    )
  `);
  await db.query(`
    create index if not exists editor_assignments_account_idx on public.editor_assignments(account_id)
  `);

  await db.query(`
    create table if not exists public.editor_drafts (
      id text primary key,
      target_id text not null,
      current_revision_id text,
      status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'published', 'reverted')),
      created_by uuid not null references public.player_profiles(account_id),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `);

  await db.query(`
    create table if not exists public.editor_draft_revisions (
      id text primary key,
      draft_id text not null references public.editor_drafts(id) on delete cascade,
      target_id text not null,
      revision_number integer not null,
      base_revision text not null,
      author_id uuid not null references public.player_profiles(account_id),
      author_name text not null,
      author_role text not null,
      status text not null check (status in ('draft', 'submitted', 'approved', 'published', 'reverted')),
      changes jsonb not null,
      validation_result jsonb not null,
      submitted_at timestamptz,
      approved_at timestamptz,
      approved_by text,
      published_at timestamptz,
      published_by text,
      reverted_at timestamptz,
      reverted_by text,
      revert_reason text,
      created_at timestamptz not null default now()
    )
  `);
  await db.query(`
    create index if not exists editor_draft_rev_draft_idx on public.editor_draft_revisions(draft_id)
  `);

  await db.query(`
    create table if not exists public.editor_applications (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references public.player_profiles(account_id),
      display_name text not null,
      requested_role text not null check (requested_role in ('modeler', 'decorator')),
      motivation text not null,
      portfolio_urls jsonb not null default '[]'::jsonb,
      target_id text,
      status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
      created_at timestamptz not null default now(),
      reviewed_at timestamptz,
      reviewed_by uuid references public.player_profiles(account_id),
      review_comment text,
      assigned_role text check (assigned_role in ('guest', 'decorator', 'modeler', 'application_admin', 'owner', 'server_admin'))
    )
  `);

  await db.query(`
    create table if not exists public.editor_draft_leases (
      draft_id text not null references public.editor_drafts(id) on delete cascade,
      account_id uuid not null references public.player_profiles(account_id) on delete cascade,
      display_name text not null,
      role text not null,
      last_heartbeat timestamptz not null default now(),
      expires_at timestamptz not null default (now() + interval '30 seconds'),
      primary key (draft_id, account_id)
    )
  `);
  await db.query(`
    create index if not exists editor_leases_draft_expires_idx on public.editor_draft_leases(draft_id, expires_at)
  `);

  await db.query(`
    create table if not exists public.editor_target_publications (
      target_id text primary key,
      active_revision_id text references public.editor_draft_revisions(id) on delete set null,
      previous_revision_id text references public.editor_draft_revisions(id) on delete set null,
      published_at timestamptz,
      published_by uuid references public.player_profiles(account_id) on delete set null,
      updated_at timestamptz not null default now()
    )
  `);
  await db.query(`
    create index if not exists editor_target_publications_active_idx on public.editor_target_publications(active_revision_id)
  `);

  await db.query(`
    create table if not exists public.editor_draft_audit_log (
      id uuid primary key default gen_random_uuid(),
      draft_id text not null references public.editor_drafts(id) on delete cascade,
      revision_id text not null references public.editor_draft_revisions(id) on delete cascade,
      target_id text not null,
      event text not null check (event in ('submitted', 'approved', 'published', 'reverted')),
      user_id uuid not null references public.player_profiles(account_id),
      user_role text not null,
      comment text,
      created_at timestamptz not null default now()
    )
  `);
  await db.query(`
    create index if not exists editor_audit_log_draft_idx on public.editor_draft_audit_log(draft_id, created_at desc)
  `);
  await db.query(`
    create index if not exists editor_audit_log_target_idx on public.editor_draft_audit_log(target_id, created_at desc)
  `);
}

/**
 * Ensures required auth tables and columns exist in PostgreSQL
 * and seeds the initial admin/owner account if not already present.
 */
export async function seedInitialOwner(db: Database, password: string = INITIAL_OWNER_CONFIG.password): Promise<SeedResult> {
  // 1. Ensure schema and tables exist first
  await ensureDatabaseSchema(db);
  await new SessionStore(db).seedInitialProfile();

  const normalizedEmail = INITIAL_OWNER_CONFIG.email.toLowerCase().trim();
  const passwordHash = await hashPassword(password);

  // Check if owner credentials already exist
  const existingCred = (await db.query(
    `select account_id from public.user_credentials where email_normalized = $1 limit 1`,
    [normalizedEmail]
  )).rows[0];

  if (existingCred) {
    const accountId = existingCred.account_id;
    // Ensure role and is_owner are up to date and display_name/username matches configured owner
    await db.query(
      `update public.player_profiles set role = 'admin', is_owner = true, display_name = $2 where account_id = $1`,
      [accountId, INITIAL_OWNER_CONFIG.username]
    );
    await db.query(
      `update public.characters set username = $2 where account_id = $1`,
      [accountId, INITIAL_OWNER_CONFIG.username]
    );
    // Never overwrite an existing password_hash / salt if owner account already exists
    await db.query(
      `insert into public.editor_assignments (account_id, role, target_id)
       values ($1, 'server_admin', null), ($1, 'owner', null)
       on conflict (account_id, role, target_id) do nothing`,
      [accountId]
    );
    return { seeded: false, accountId };
  }

  // Check if profile exists by username
  const existingProfile = (await db.query(
    `select account_id from public.player_profiles where lower(display_name) = lower($1) limit 1`,
    [INITIAL_OWNER_CONFIG.username]
  )).rows[0];

  const accountId = await db.transaction(async (tx) => {
    let accId: string;
    if (existingProfile) {
      accId = existingProfile.account_id;
      await tx.query(
        `update public.player_profiles set role = 'admin', is_owner = true where account_id = $1`,
        [accId]
      );
      await tx.query(
        `insert into public.characters (account_id, username)
         values ($1, $2)
         on conflict (account_id) do nothing`,
        [accId, INITIAL_OWNER_CONFIG.username]
      );
      await tx.query(
        `insert into public.coin_accounts (account_id, balance)
         values ($1, 5000)
         on conflict do nothing`,
        [accId]
      );
    } else {
      // Create new player profile
      // Using a deterministic valid UUID for auth_user_id
      const insertProfile = await tx.query(
        `insert into public.player_profiles (display_name, role, is_owner, auth_user_id)
         values ($1, 'admin', true, '00000000-0000-4000-8000-000000000001')
         on conflict (auth_user_id) do update set role = 'admin', is_owner = true, display_name = excluded.display_name
         returning account_id`,
        [INITIAL_OWNER_CONFIG.username]
      );
      accId = insertProfile.rows[0].account_id;

      // Character & initial coin account
      const charRes = await tx.query(
        `insert into public.characters (account_id, username)
         values ($1, $2)
         on conflict (account_id) do update set username = excluded.username
         returning id`,
        [accId, INITIAL_OWNER_CONFIG.username]
      );
      const charId = charRes.rows[0]?.id;
      if (charId) {
        await tx.query(
          `insert into public.inventory_items (character_id, item_id, quantity, slot_index)
           values ($1, 'potion_red', 3, 0)
           on conflict do nothing`,
          [charId]
        );
      }
      await tx.query(
        `insert into public.coin_accounts (account_id, balance)
         values ($1, 5000)
         on conflict do nothing`,
        [accId]
      );
    }

    // Insert user credentials with scrypt hash (only seed on first-time creation)
    await tx.query(
      `insert into public.user_credentials (account_id, email, email_normalized, password_hash, email_confirmed_at)
       values ($1, $2, $3, $4, now())
       on conflict (email_normalized) do nothing`,
      [accId, INITIAL_OWNER_CONFIG.email, normalizedEmail, passwordHash]
    );

    return accId;
  });

  await db.query(
    `insert into public.editor_assignments (account_id, role, target_id)
     values ($1, 'server_admin', null), ($1, 'owner', null)
     on conflict (account_id, role, target_id) do nothing`,
    [accountId]
  );

  return { seeded: true, accountId };
}
