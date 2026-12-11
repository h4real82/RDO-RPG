-- Native account, profile and editor base schema. Existing installations are upgraded in place.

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

alter table public.player_profiles add column if not exists discord_id text;
alter table public.player_profiles add column if not exists discord_name text;
alter table public.player_profiles add column if not exists discord_avatar text;

create unique index if not exists player_profiles_discord_id_uidx
  on public.player_profiles(discord_id)
  where discord_id is not null;

create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references public.player_profiles(account_id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.coin_accounts (
  account_id uuid primary key references public.player_profiles(account_id) on delete cascade,
  balance bigint not null default 0
);

create table if not exists public.coin_entries (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  event_id text not null,
  amount bigint not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.account_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  event_id text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  item_id text not null,
  quantity int not null,
  slot_index int not null
);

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

create table if not exists public.gameplay_leases (
  account_id uuid primary key references public.player_profiles(account_id) on delete cascade,
  session_id text not null,
  fence bigint not null default 1,
  checkpoint jsonb,
  expires_at timestamptz not null
);

alter table public.gameplay_leases add column if not exists fence bigint not null default 1;

create table if not exists public.editor_assignments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  role text not null check (role in ('guest', 'decorator', 'modeler', 'application_admin', 'owner', 'server_admin')),
  target_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint editor_assignments_unique unique (account_id, role, target_id)
);

create index if not exists editor_assignments_account_idx on public.editor_assignments(account_id);

create table if not exists public.editor_drafts (
  id text primary key,
  target_id text not null,
  current_revision_id text,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'published', 'reverted')),
  created_by uuid not null references public.player_profiles(account_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
);

create index if not exists editor_draft_rev_draft_idx on public.editor_draft_revisions(draft_id);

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
);

create table if not exists public.editor_draft_leases (
  draft_id text not null references public.editor_drafts(id) on delete cascade,
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  display_name text not null,
  role text not null,
  last_heartbeat timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 seconds'),
  primary key (draft_id, account_id)
);

create index if not exists editor_leases_draft_expires_idx on public.editor_draft_leases(draft_id, expires_at);

create table if not exists public.editor_target_publications (
  target_id text primary key,
  active_revision_id text references public.editor_draft_revisions(id) on delete set null,
  previous_revision_id text references public.editor_draft_revisions(id) on delete set null,
  published_at timestamptz,
  published_by uuid references public.player_profiles(account_id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists editor_target_publications_active_idx on public.editor_target_publications(active_revision_id);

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
);

create index if not exists editor_audit_log_draft_idx on public.editor_draft_audit_log(draft_id, created_at desc);

create index if not exists editor_audit_log_target_idx on public.editor_draft_audit_log(target_id, created_at desc);
