-- Track staging cookie sessions, live online/offline last_seen_at, revocation, and optional mail target
alter table public.staging_invites
  add column if not exists cookie_id text,
  add column if not exists last_seen_at timestamptz,
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references public.player_profiles(account_id) on delete set null,
  add column if not exists email_sent_to text;

create index if not exists idx_staging_invites_cookie on public.staging_invites(cookie_id);
create index if not exists idx_staging_invites_ip on public.staging_invites(redeemed_ip);
