-- Staging Magic-Link issuance and redemption audit (including join IP & user-agent)
create table if not exists public.staging_invites (
  invite_id text primary key,
  created_by uuid references public.player_profiles(account_id) on delete set null,
  note text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz,
  redeemed_ip text,
  user_agent text
);

create index if not exists idx_staging_invites_created on public.staging_invites(created_at desc);
alter table public.staging_invites enable row level security;
revoke all on public.staging_invites from public;
