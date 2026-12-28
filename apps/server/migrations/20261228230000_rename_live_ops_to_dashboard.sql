-- Rename audit log tool_source value 'live_ops' -> 'dashboard' (idempotent forward migration)

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'admin_audit_logs_tool_source_check'
      and conrelid = 'public.admin_audit_logs'::regclass
  ) then
    alter table public.admin_audit_logs drop constraint admin_audit_logs_tool_source_check;
  end if;
end $$;

update public.admin_audit_logs
set tool_source = 'dashboard'
where tool_source = 'live_ops';

alter table public.admin_audit_logs
  add constraint admin_audit_logs_tool_source_check
  check (tool_source in ('worldeditor', 'asset_manager', 'logic_console', 'dashboard', 'ads_manager'));
