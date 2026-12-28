insert into public.characters (account_id, username)
select p.account_id, p.display_name
from public.player_profiles p
where not exists (select 1 from public.characters c where c.account_id = p.account_id)
on conflict (account_id) do nothing;
