-- Migration: Chaos Emergence V5.0 Socio-Economic Ecosystem
-- Linear Milestone: M-CHAOS-V5 (H4R-221 - H4R-228)
-- Targets: Persistent server runs, economic modifiers, social engineering states, and special chaotic entities

CREATE TABLE IF NOT EXISTS public.server_run_states (
  run_id text PRIMARY KEY,
  cop_kill_count_station integer NOT NULL DEFAULT 0,
  cocaine_price_modifier numeric(5,2) NOT NULL DEFAULT 1.00 CHECK (cocaine_price_modifier >= 0.20),
  city_hygiene_level numeric(5,2) NOT NULL DEFAULT 100.00 CHECK (city_hygiene_level BETWEEN 0 AND 100),
  active_cat_count_saloon integer NOT NULL DEFAULT 0,
  chaos_index integer NOT NULL DEFAULT 0 CHECK (chaos_index BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.npc_social_states (
  npc_id text PRIMARY KEY,
  role text NOT NULL,
  is_prostituted boolean NOT NULL DEFAULT false,
  alcoholism_level integer NOT NULL DEFAULT 0 CHECK (alcoholism_level BETWEEN 0 AND 100),
  bribed_by_character_id uuid REFERENCES public.characters(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.special_entity_instances (
  id text PRIMARY KEY,
  entity_type text NOT NULL CHECK (entity_type IN ('gizmo', 'gremlin', 'care_bear', 'alf', 'gsg9')),
  state_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
  pos_x numeric(12,4) NOT NULL DEFAULT 0,
  pos_y numeric(12,4) NOT NULL DEFAULT 0,
  pos_z numeric(12,4) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed initial default server run state
INSERT INTO public.server_run_states (run_id, cop_kill_count_station, cocaine_price_modifier, city_hygiene_level, active_cat_count_saloon, chaos_index)
VALUES ('run_default', 0, 1.00, 100.00, 0, 0)
ON CONFLICT (run_id) DO NOTHING;

-- Seed initial NPC social states for municipal cleaning crew
INSERT INTO public.npc_social_states (npc_id, role, is_prostituted, alcoholism_level)
VALUES 
  ('cleaner_01', 'cleaner', false, 0),
  ('cleaner_02', 'cleaner', false, 0),
  ('cleaning_boss_valentine', 'cleaning_boss', false, 0)
ON CONFLICT (npc_id) DO NOTHING;

-- Enable Row Level Security (RLS)
ALTER TABLE public.server_run_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.npc_social_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.special_entity_instances ENABLE ROW LEVEL SECURITY;

-- Revoke public access, authoritative backend service role only
REVOKE ALL ON public.server_run_states, public.npc_social_states, public.special_entity_instances FROM public, anon, authenticated;
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.server_run_states, public.npc_social_states, public.special_entity_instances TO service_role;

COMMENT ON TABLE public.server_run_states IS 'Persistent municipal and criminal economy state across server runs.';
COMMENT ON TABLE public.npc_social_states IS 'Social status mutations including prostitution and alcoholism.';
COMMENT ON TABLE public.special_entity_instances IS 'Active instances of Gizmo, Gremlin, Care Bear, ALF, and GSG9 operatives.';
