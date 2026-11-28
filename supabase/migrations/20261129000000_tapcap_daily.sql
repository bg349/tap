-- Daily Tapcap notification: "Your Tapcap is ready", sent once a day at a good local time.
-- Default send time is 8 PM local; people can pick an hour, or leave it on Auto (their own busiest
-- hour over the last 30 days plus one, kept between 6 PM and 10 PM). Skips days with no activity.

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('friend_request', 'friend_accepted', 'reaction', 'comment', 'join_in', 'join_back', 'tapcap'));

alter table public.push_prefs add column if not exists tapcap boolean not null default true;
alter table public.push_prefs add column if not exists tapcap_hour smallint check (tapcap_hour between 0 and 23);
alter table public.push_prefs add column if not exists tz text;
alter table public.push_prefs add column if not exists tapcap_last date;

-- The browser reports its time zone; only real zone names are kept.
create or replace function public.set_my_tz(p_tz text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or p_tz is null then return; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then return; end if;
  insert into public.push_prefs (user_id, tz) values (uid, p_tz)
  on conflict (user_id) do update set tz = excluded.tz where public.push_prefs.tz is distinct from excluded.tz;
end $$;
revoke all on function public.set_my_tz(text) from public, anon;
grant execute on function public.set_my_tz(text) to authenticated;

-- Auto send hour: the hour they are most active (last 30 days) + 1, clamped to 18-22; 20 if too little data.
create or replace function private.tapcap_auto_hour(p_user uuid, p_tz text) returns int
language sql stable security definer set search_path = '' as $$
  with h as (
    select extract(hour from occurred_at at time zone p_tz)::int as hr, count(*) as c
    from public.items where user_id = p_user and occurred_at > now() - interval '30 days' group by 1
  )
  select case when (select coalesce(sum(c), 0) from h) < 10 then 20
              else (select least(22, greatest(18, hr + 1)) from h order by c desc, hr desc limit 1) end;
$$;

create or replace function private.tapcap_tick() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; local_now timestamp; target int; hr int;
begin
  for r in
    select pr.user_id, pr.tz, pr.tapcap_hour, pr.tapcap_last
    from public.push_prefs pr
    join pg_catalog.pg_timezone_names z on z.name = pr.tz
    where pr.tapcap
  loop
    begin
      local_now := now() at time zone r.tz;
      continue when r.tapcap_last = local_now::date;
      target := coalesce(r.tapcap_hour, private.tapcap_auto_hour(r.user_id, r.tz));
      hr := extract(hour from local_now)::int;
      continue when hr < target or hr > least(target + 2, 23);
      continue when not exists (
        select 1 from public.items i
        where i.user_id = r.user_id and i.occurred_at >= (local_now::date)::timestamp at time zone r.tz
      );
      insert into public.notifications (user_id, actor_id, type) values (r.user_id, r.user_id, 'tapcap');
      update public.push_prefs set tapcap_last = local_now::date where user_id = r.user_id;
      n := n + 1;
    exception when others then
      null; -- one person's problem never stops the rest
    end;
  end loop;
  return n;
end $$;
revoke all on function private.tapcap_tick() from public, anon, authenticated;

-- Run every hour at :05 (pg_cron; the same extension the sync job uses).
select cron.schedule('tap-tapcap', '5 * * * *', $$select private.tapcap_tick()$$);

-- Push delivery: honour the new preference.
create or replace function public.push_targets(p_secret text, p_id uuid)
returns table (type text, actor_name text, emoji text, item_title text, detail text, endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.push_ok(p_secret) then raise exception 'not allowed'; end if;
  return query
    select n.type, p.display_name, n.emoji, i.title, n.detail, s.endpoint, s.p256dh, s.auth
    from public.notifications n
    join public.profiles p on p.id = n.actor_id
    join public.push_subscriptions s on s.user_id = n.user_id
    left join public.items i on i.id = n.item_id
    left join public.push_prefs pr on pr.user_id = n.user_id
    where n.id = p_id
      and case n.type
            when 'friend_request' then coalesce(pr.friend_request, true)
            when 'friend_accepted' then coalesce(pr.friend_accepted, true)
            when 'reaction' then coalesce(pr.reaction, true)
            when 'comment' then coalesce(pr.comment, true)
            when 'join_in' then coalesce(pr.join_in, true)
            when 'join_back' then coalesce(pr.join_in, true)
            when 'tapcap' then coalesce(pr.tapcap, true)
            else false end;
end $$;
