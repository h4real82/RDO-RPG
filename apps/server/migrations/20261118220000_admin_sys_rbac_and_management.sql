-- ============================================================
-- RDO-RPG ADMIN-SYS Milestone Architecture: Schema Migration
-- Milestone: ADMIN-SYS (H4R-184 & H4R-246..H4R-249)
-- Description: RBAC, Owner-tier isolation, Native Scrypt auth tables,
--              Asset-Manager repository, Worldeditor layout diffs,
--              Logic-Management Console, Live Ops audit logs & Ads-Management.
-- ============================================================

-- 1. Extend player_profiles with RBAC, Owner Tag and moderation flags
do $$ begin
  alter table public.player_profiles add column if not exists role text not null default 'user' check (role in ('user', 'admin', 'gamemaster'));
  alter table public.player_profiles add column if not exists is_owner boolean not null default false;
  alter table public.player_profiles add column if not exists is_banned boolean not null default false;
  alter table public.player_profiles add column if not exists is_muted boolean not null default false;
exception when others then null; end $$;

create index if not exists idx_player_profiles_role on public.player_profiles(role);
create index if not exists idx_player_profiles_is_owner on public.player_profiles(is_owner);

-- 2. Native Scrypt Credentials and Auth Tokens (Pure PostgreSQL, zero Supabase)
create table if not exists public.user_credentials (
  account_id uuid primary key references public.player_profiles(account_id) on delete cascade,
  email text not null,
  email_normalized text not null unique,
  password_hash text not null,
  email_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.auth_tokens (
  token_hash text primary key,
  account_id uuid not null references public.player_profiles(account_id) on delete cascade,
  kind text not null check (kind in ('verify', 'reset')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_auth_tokens_account on public.auth_tokens(account_id);

-- 3. Tool 2: Asset-Manager Repository (H4R-247)
create table if not exists public.admin_assets (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null, -- 'architecture', 'prop', 'furniture', 'character', 'flora', 'texture'
  tags text[] not null default '{}',
  lod_class text not null default 'high' check (lod_class in ('high', 'med', 'low', 'slod', 'vlow', 'unknown')),
  model_path text,
  texture_maps jsonb not null default '{}'::jsonb, -- { albedo, normal, roughness, metallic, ao, emissive }
  vertex_count int not null default 0 check (vertex_count >= 0),
  poly_count int not null default 0 check (poly_count >= 0),
  bounding_box jsonb not null default '{}'::jsonb, -- { min: [x,y,z], max: [x,y,z], size: [x,y,z] }
  file_size_bytes bigint not null default 0 check (file_size_bytes >= 0),
  status text not null default 'draft' check (status in ('active', 'deprecated', 'in_review', 'draft')),
  gameplay_properties jsonb not null default '{}'::jsonb, -- { interactable, collision_type, walkable, flammable }
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_admin_assets_category on public.admin_assets(category);
create index if not exists idx_admin_assets_status on public.admin_assets(status);
create index if not exists idx_admin_assets_tags on public.admin_assets using gin(tags);

-- 4. Tool 1: Worldeditor Layout Diffs (H4R-246)
create table if not exists public.world_layout_diffs (
  id uuid primary key default gen_random_uuid(),
  environment text not null, -- 'saints_hotel_f1', 'valentine_exterior', etc.
  version int not null default 1 check (version >= 1),
  author_id uuid references public.player_profiles(account_id) on delete set null,
  diff_payload jsonb not null, -- { added: [], modified: [], removed: [], metadata: {} }
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_world_layout_diffs_env on public.world_layout_diffs(environment, is_active);

-- 5. Tool 3: Logic-Management Console (H4R-248)
create table if not exists public.game_logic_nodes (
  id uuid primary key default gen_random_uuid(),
  graph_id text not null,
  node_type text not null check (node_type in ('trigger', 'condition', 'action', 'state', 'npc_spawn')),
  title text not null,
  implementation_status text not null default 'planned' check (implementation_status in ('planned', 'in_progress', 'implemented')),
  config jsonb not null default '{}'::jsonb, -- { min_range, max_range, event_triggers, params }
  connections jsonb not null default '[]'::jsonb, -- [ { target_node_id, port, type } ]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_game_logic_nodes_graph on public.game_logic_nodes(graph_id, implementation_status);

create table if not exists public.logic_snapshots (
  id uuid primary key default gen_random_uuid(),
  graph_id text not null,
  version_tag text not null,
  snapshot_data jsonb not null,
  created_by uuid references public.player_profiles(account_id) on delete set null,
  created_at timestamptz not null default now(),
  constraint uq_logic_snapshot unique (graph_id, version_tag)
);
create index if not exists idx_logic_snapshots_graph on public.logic_snapshots(graph_id);

create table if not exists public.npc_spawn_configs (
  id uuid primary key default gen_random_uuid(),
  npc_key text not null unique,
  name text not null,
  role text not null,
  spawn_type text not null check (spawn_type in ('static', 'schedule', 'conditional', 'cinematic', 'event')),
  conditions jsonb not null default '{}'::jsonb, -- { time_of_day, weather, player_level, flags }
  behavior_tree jsonb not null default '{}'::jsonb,
  preferences jsonb not null default '{}'::jsonb,
  cinematic_sequence jsonb,
  implementation_status text not null default 'planned' check (implementation_status in ('planned', 'implemented')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_npc_spawn_type on public.npc_spawn_configs(spawn_type, implementation_status);

-- 6. Tool 4: Live Ops Audit Trail (H4R-249 Part A)
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.player_profiles(account_id) on delete cascade,
  tool_source text not null check (tool_source in ('worldeditor', 'asset_manager', 'logic_console', 'live_ops', 'ads_manager')),
  action text not null,
  target_id text,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_admin_audit_source on public.admin_audit_logs(tool_source, created_at desc);

-- 7. Tool 5: Ads-Management Campaigns (H4R-249 Part B)
create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  placement text not null check (placement in ('cinema_lantern', 'billboard_wood', 'saloon_table', 'wanted_board')),
  target_location text not null default 'valentine_all',
  ad_media_url text not null,
  status text not null default 'review' check (status in ('active', 'paused', 'ended', 'review')),
  rotation_weight int not null default 1 check (rotation_weight >= 1),
  impressions_count bigint not null default 0 check (impressions_count >= 0),
  clicks_count bigint not null default 0 check (clicks_count >= 0),
  budget_total numeric(12,2) not null default 0.00 check (budget_total >= 0),
  budget_spent numeric(12,2) not null default 0.00 check (budget_spent >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_ad_campaigns_placement on public.ad_campaigns(placement, status);

-- 8. Enable Row-Level Security across all administrative tables
alter table public.user_credentials enable row level security;
alter table public.auth_tokens enable row level security;
alter table public.admin_assets enable row level security;
alter table public.world_layout_diffs enable row level security;
alter table public.game_logic_nodes enable row level security;
alter table public.logic_snapshots enable row level security;
alter table public.npc_spawn_configs enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.ad_campaigns enable row level security;

-- Revoke all direct client queries; strictly allow access via service_role/backend
revoke all on public.user_credentials, public.auth_tokens, public.admin_assets,
  public.world_layout_diffs, public.game_logic_nodes, public.logic_snapshots,
  public.npc_spawn_configs, public.admin_audit_logs, public.ad_campaigns
  from public, anon, authenticated;

grant select, insert, update, delete on
  public.user_credentials, public.auth_tokens, public.admin_assets,
  public.world_layout_diffs, public.game_logic_nodes, public.logic_snapshots,
  public.npc_spawn_configs, public.admin_audit_logs, public.ad_campaigns
  to service_role;
