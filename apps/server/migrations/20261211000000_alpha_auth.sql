-- Restore the OAuth link state store on clean installs and harden existing account schemas.
create index if not exists app_sessions_account_idx on public.app_sessions(account_id);

create table if not exists public.discord_link_flows (
  state_hash text primary key,
  token_hash text not null references public.app_sessions(token_hash) on delete cascade,
  expires_at timestamptz not null default now() + interval '5 minutes'
);

alter table public.app_sessions enable row level security;
alter table public.discord_link_flows enable row level security;
revoke all on public.app_sessions, public.discord_link_flows from public;

-- Older seeds attempted ON CONFLICT on a nullable target and could insert duplicate global grants.
with global_grants as (
  select id, row_number() over (partition by account_id, role order by created_at, id) as occurrence
  from public.editor_assignments
  where target_id is null
)
delete from public.editor_assignments
where id in (select id from global_grants where occurrence > 1);

create unique index if not exists editor_assignments_global_uidx
  on public.editor_assignments(account_id, role) where target_id is null;
