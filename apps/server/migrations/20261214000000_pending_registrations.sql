create table if not exists public.pending_registrations (
  email_normalized text primary key,
  email text not null,
  display_name text not null,
  token_hash text not null unique,
  token_expires_at timestamptz not null,
  sent_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index if not exists pending_registrations_expiry_idx on public.pending_registrations(expires_at);
create index if not exists auth_tokens_expiry_idx on public.auth_tokens(expires_at);
alter table public.pending_registrations enable row level security;
revoke all on public.pending_registrations from public;
