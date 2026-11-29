-- Quiet hours: during the window you pick (in your own time zone), Tap holds back push notifications.
-- Nothing is lost: everything still shows up in the app's notification list.
alter table public.push_prefs add column if not exists quiet_start smallint check (quiet_start between 0 and 23);
alter table public.push_prefs add column if not exists quiet_end smallint check (quiet_end between 0 and 23);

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
            else false end
      and not (
        pr.quiet_start is not null and pr.quiet_end is not null and pr.quiet_start <> pr.quiet_end
        and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = pr.tz)
        and (
          case when pr.quiet_start < pr.quiet_end
            then extract(hour from now() at time zone pr.tz) >= pr.quiet_start and extract(hour from now() at time zone pr.tz) < pr.quiet_end
            else extract(hour from now() at time zone pr.tz) >= pr.quiet_start or extract(hour from now() at time zone pr.tz) < pr.quiet_end
          end)
      );
end $$;
