create table public.staging_invite_redemptions (
  invite_id text primary key,
  expires_at timestamptz not null
);
