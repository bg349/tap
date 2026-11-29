-- Tapcap catch-up window: drops at 8:00 PM local, but a missed/late user still gets it until 11:59 PM
-- (was cut off at 10 PM). One per local day via tapcap_last; skipped if sharing is paused or there was no activity today.
create or replace function private.tapcap_tick() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; local_now timestamp; hr int;
begin
  for r in
    select pr.user_id, pr.tz, pr.tapcap_last
    from public.push_prefs pr
    join pg_catalog.pg_timezone_names z on z.name = pr.tz
    where pr.tapcap
  loop
    begin
      local_now := now() at time zone r.tz;
      continue when r.tapcap_last = local_now::date;
      hr := extract(hour from local_now)::int;
      continue when hr < 20;
      continue when not private.sharing_on(r.user_id);
      continue when not exists (
        select 1 from public.items i
        where i.user_id = r.user_id and i.occurred_at >= (local_now::date)::timestamp at time zone r.tz
      );
      insert into public.notifications (user_id, actor_id, type) values (r.user_id, r.user_id, 'tapcap');
      update public.push_prefs set tapcap_last = local_now::date where user_id = r.user_id;
      n := n + 1;
    exception when others then
      null;
    end;
  end loop;
  return n;
end $$;
revoke all on function private.tapcap_tick() from public, anon, authenticated;
