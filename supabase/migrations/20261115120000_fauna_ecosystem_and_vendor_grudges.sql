-- Migration: Fauna Ecosystem, Stray Pets & Vendor Grudges
-- H4R-212: additive schema for emergent ecosystem and vendor vengeance

create table if not exists public.world_fauna_zones (
  zone_id text primary key,
  rodent_density numeric(5,2) not null default 1.0 check (rodent_density >= 0),
  bird_density numeric(5,2) not null default 1.0 check (bird_density >= 0),
  stray_cat_count integer not null default 5 check (stray_cat_count >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.player_pets (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  species text not null check (species in ('cat', 'dog')),
  pet_name text not null,
  loyalty integer not null default 0 check (loyalty between 0 and 100),
  is_rescued boolean not null default false,
  perks text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vendor_grudges (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  vendor_id text not null,
  grudge_level integer not null default 0 check (grudge_level between 0 and 100),
  robbery_count integer not null default 0,
  assassination_pending boolean not null default false,
  last_incident_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (character_id, vendor_id)
);

create table if not exists public.fauna_nests (
  id text primary key,
  zone_id text not null references public.world_fauna_zones(zone_id),
  species text not null,
  pos_x numeric(12,4) not null,
  pos_y numeric(12,4) not null,
  elevation numeric(12,4) not null,
  egg_count integer not null default 3 check (egg_count between 0 and 6),
  hatch_progress numeric(5,2) not null default 0 check (hatch_progress between 0 and 100),
  updated_at timestamptz not null default now()
);

-- Seed initial fauna zones for Valentine
insert into public.world_fauna_zones (zone_id, rodent_density, bird_density, stray_cat_count)
values 
  ('valentine_commercial', 0.8, 1.2, 4),
  ('valentine_residential', 0.5, 1.5, 6),
  ('valentine_livestock', 1.8, 0.9, 3),
  ('valentine_churchyard', 0.3, 2.0, 5),
  ('valentine_station', 1.2, 1.4, 4)
on conflict (zone_id) do nothing;

-- Enable RLS
alter table public.world_fauna_zones enable row level security;
alter table public.player_pets enable row level security;
alter table public.vendor_grudges enable row level security;
alter table public.fauna_nests enable row level security;

-- Revoke public access, authoritative backend only
revoke all on public.world_fauna_zones, public.player_pets, public.vendor_grudges, public.fauna_nests from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.world_fauna_zones,
  public.player_pets, public.vendor_grudges, public.fauna_nests to service_role;

comment on table public.world_fauna_zones is 'Ecological density state per world subsector.';
comment on table public.player_pets is 'Player companion animals, rescues and loyalty levels.';
comment on table public.vendor_grudges is 'Persistent vendor feud and assassination readiness.';
comment on table public.fauna_nests is 'World nests, egg inventory, and hatching progress.';
