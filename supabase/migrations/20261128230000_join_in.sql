-- "Join in" / "Tap back": ask to join a friend's live activity; they can tap back.
-- Respects friendship, blocks, mutes, paused sharing and private sessions (via can_view_item).

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('friend_request', 'friend_accepted', 'reaction', 'comment', 'join_in', 'join_back'));

alter table public.push_prefs add column if not exists join_in boolean not null default true;

-- Ask to join a friend's live activity. Returns 'sent', 'slow' (rate limited) or 'unavailable'.
create or replace function public.join_in(p_friend uuid, p_source text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); it record;
begin
  if me is null or p_friend is null or p_friend = me then return 'unavailable'; end if;
  select i.id, i.source into it
    from public.items i
    where i.user_id = p_friend and i.source = p_source and i.occurred_at > now() - interval '15 minutes'
      and private.can_view_item(i.user_id, i.source, i.hidden)
    order by i.occurred_at desc limit 1;
  if not found then return 'unavailable'; end if;
  if private.is_blocked(me, p_friend) then return 'unavailable'; end if;
  if exists (select 1 from public.notifications where user_id = p_friend and actor_id = me and type = 'join_in'
             and created_at > now() - interval '10 minutes') then return 'slow'; end if;
  if (select count(*) from public.notifications where actor_id = me and type = 'join_in'
        and created_at > now() - interval '1 hour') >= 15 then return 'slow'; end if;
  -- They muted me: look like it worked, deliver nothing.
  if private.is_muted(p_friend, me) then return 'sent'; end if;
  insert into public.notifications (user_id, actor_id, type, item_id, detail)
  values (p_friend, me, 'join_in', it.id, it.source);
  return 'sent';
end $$;

-- Reply to a join-in. Returns 'sent', 'expired' or 'unavailable'.
create or replace function public.tap_back(p_notification uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); n record;
begin
  if me is null then return 'unavailable'; end if;
  select * into n from public.notifications where id = p_notification and user_id = me and type = 'join_in';
  if not found or private.is_blocked(me, n.actor_id) then return 'unavailable'; end if;
  if exists (select 1 from public.notifications where user_id = n.actor_id and actor_id = me and type = 'join_back'
             and created_at > n.created_at) then return 'sent'; end if;
  if n.created_at < now() - interval '2 hours' then return 'expired'; end if;
  if not private.is_muted(n.actor_id, me) then
    insert into public.notifications (user_id, actor_id, type, item_id, detail)
    values (n.actor_id, me, 'join_back', n.item_id, n.detail);
  end if;
  update public.notifications set read_at = coalesce(read_at, now()) where id = n.id;
  return 'sent';
end $$;

revoke all on function public.join_in(uuid, text), public.tap_back(uuid) from public, anon;
grant execute on function public.join_in(uuid, text), public.tap_back(uuid) to authenticated;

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
            else false end;
end $$;
