-- Tapcap drops for everyone at the same local clock time: 8:00 PM in each person's time zone.
-- (Per-person hours are retired; the on/off switch stays.) A missed tick catches up until 10 PM.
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
      continue when hr < 20 or hr > 21;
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

-- Check every 5 minutes so the drop lands right at 8:00 PM.
select cron.schedule('tap-tapcap', '*/5 * * * *', $$select private.tapcap_tick()$$);
