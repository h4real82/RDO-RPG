-- Legacy holds keep their existing rows, IDs and values. The mode default classifies them as singleplayer.
alter table public.inventory_items add column if not exists game_mode text not null default 'singleplayer'
  check (game_mode in ('singleplayer', 'multiplayer', 'discord'));
create index if not exists inventory_items_character_mode_idx on public.inventory_items(character_id,game_mode);

create table if not exists public.mode_coin_accounts (
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  mode text not null check (mode in ('multiplayer', 'discord')),
  balance bigint not null default 0 check (balance >= 0),
  primary key (account_id,mode)
);
create table if not exists public.mode_coin_entries (
  account_id uuid not null,
  mode text not null,
  event_id text not null,
  amount bigint not null,
  reason text not null,
  created_at timestamptz not null default now(),
  primary key (account_id,mode,event_id),
  foreign key (account_id,mode) references public.mode_coin_accounts(account_id,mode) on delete cascade
);
create table if not exists public.mode_account_events (
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  mode text not null check (mode in ('multiplayer', 'discord')),
  event_id text not null,
  payload jsonb not null,
  primary key (account_id,mode,event_id)
);

create table if not exists public.session_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80)
);
create table if not exists public.session_base_manifests (
  sha256 text primary key check (sha256 ~ '^[a-f0-9]{64}$'),
  manifest text not null
);
create table if not exists public.session_profile_revisions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.session_profiles(id),
  revision_number integer not null check (revision_number > 0),
  base_revision text not null,
  manifest_sha256 text references public.session_base_manifests(sha256),
  config_revision text not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  unique (profile_id,revision_number)
);
create table if not exists public.session_profile_publications (
  profile_revision_id uuid not null references public.session_profile_revisions(id),
  target_id text not null,
  editor_revision_id text not null references public.editor_draft_revisions(id),
  primary key (profile_revision_id,target_id)
);
create table if not exists public.session_profile_defaults (
  mode text primary key check (mode in ('singleplayer', 'multiplayer', 'discord')),
  profile_id uuid not null references public.session_profiles(id)
);
create table if not exists public.session_profile_mode_revisions (
  mode text not null check (mode in ('singleplayer', 'multiplayer', 'discord')),
  revision_id uuid not null references public.session_profile_revisions(id),
  primary key (mode,revision_id)
);
create table if not exists public.game_saves (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  mode text not null check (mode in ('singleplayer', 'multiplayer', 'discord')),
  profile_revision_id uuid not null references public.session_profile_revisions(id),
  name text not null check (length(name) between 1 and 80),
  pose jsonb not null,
  active_time_ms bigint not null check (active_time_ms >= 0),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  saved_at timestamptz not null default now(),
  foreign key (mode,profile_revision_id) references public.session_profile_mode_revisions(mode,revision_id)
);
create index if not exists game_saves_account_mode_idx on public.game_saves(account_id,mode,saved_at desc);
create table if not exists public.game_save_requests (
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  mode text not null check (mode in ('singleplayer', 'multiplayer', 'discord')),
  request_id text not null,
  fingerprint text not null,
  save_id uuid not null references public.game_saves(id) on delete cascade,
  result jsonb not null,
  primary key (account_id,mode,request_id)
);

alter table public.mode_coin_accounts enable row level security;
alter table public.mode_coin_entries enable row level security;
alter table public.mode_account_events enable row level security;
alter table public.session_profiles enable row level security;
alter table public.session_base_manifests enable row level security;
alter table public.session_profile_revisions enable row level security;
alter table public.session_profile_publications enable row level security;
alter table public.session_profile_defaults enable row level security;
alter table public.session_profile_mode_revisions enable row level security;
alter table public.game_saves enable row level security;
alter table public.game_save_requests enable row level security;
