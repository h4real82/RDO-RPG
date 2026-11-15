-- Native account authentication (scrypt password hashes, local verify/reset tokens).
-- Replaces the former external auth provider; server-only access via service_role.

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
create index if not exists auth_tokens_account_idx on public.auth_tokens(account_id);

alter table public.user_credentials enable row level security;
alter table public.auth_tokens enable row level security;

revoke all on public.user_credentials, public.auth_tokens from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.user_credentials, public.auth_tokens to service_role;

comment on table public.user_credentials is 'Native e-mail/password credentials with scrypt hashes; local server auth only.';
comment on table public.auth_tokens is 'Short-lived e-mail verification and password reset tokens, stored hashed.';
