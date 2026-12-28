create table if not exists public.moderation_reports (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  reporter_session_id text not null,
  reporter_username text not null,
  target_session_id text not null,
  target_username text not null,
  reason text not null,
  message_id text,
  details text,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references public.player_profiles(account_id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_moderation_reports_status_created
  on public.moderation_reports(status, created_at desc);

alter table public.moderation_reports enable row level security;
