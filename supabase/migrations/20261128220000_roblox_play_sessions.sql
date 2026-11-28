-- Roblox play sessions: lets a "playing now" row be updated as the session goes on, and closed
-- with the real duration. Safe to run more than once.

-- 1. A new row for an existing open Roblox session updates that row instead of being skipped.
create or replace function private.roblox_session_merge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'roblox' and new.kind in ('playing', 'played') then
    update public.items
       set kind = new.kind, title = new.title, detail = new.detail, payload = new.payload, occurred_at = new.occurred_at
     where user_id = new.user_id and source = 'roblox' and external_id = new.external_id and kind = 'playing';
    if found then return null; end if;
  end if;
  return new;
end $$;

drop trigger if exists roblox_session_merge on public.items;
create trigger roblox_session_merge before insert on public.items
  for each row execute function private.roblox_session_merge();

-- 2. Lets the sync read an account's recent play sessions (the open one, if any).
create or replace function public.play_context(p_secret text, target uuid, p_source text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.cron_ok(p_secret) or (select auth.uid()) = target) then raise exception 'not allowed'; end if;
  return coalesce((
    select jsonb_agg(x) from (
      select external_id, kind, title, payload, occurred_at from public.items
      where user_id = target and source = p_source and kind in ('playing', 'played')
      order by occurred_at desc limit 12
    ) x
  ), '[]'::jsonb);
end $$;

revoke execute on function public.play_context(text, uuid, text) from public;
grant execute on function public.play_context(text, uuid, text) to anon, authenticated;
