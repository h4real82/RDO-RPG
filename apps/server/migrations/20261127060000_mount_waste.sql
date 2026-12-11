create table if not exists public.mount_waste (
  world_scope text not null,
  id uuid not null,
  owner_id text not null,
  x double precision not null,
  y double precision not null,
  z double precision not null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  primary key (world_scope, id)
);

create index if not exists mount_waste_active_world_idx
  on public.mount_waste(world_scope, created_at) where removed_at is null;
alter table public.mount_waste enable row level security;
