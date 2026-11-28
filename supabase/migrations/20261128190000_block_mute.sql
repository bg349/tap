-- Block and mute. Block: removes any friendship, hides each of you from the other everywhere.
-- Mute: you stop seeing their activity and their reaction/comment notifications; they are not told.

create table if not exists public.blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create table if not exists public.mutes (
  muter uuid not null references public.profiles(id) on delete cascade,
  muted uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter, muted),
  check (muter <> muted)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked);

alter table public.blocks enable row level security;
alter table public.mutes enable row level security;
revoke all on public.blocks, public.mutes from anon, authenticated;
grant select, delete on public.blocks, public.mutes to authenticated;
create policy "blocks read own" on public.blocks for select to authenticated using (blocker = (select auth.uid()));
create policy "blocks delete own" on public.blocks for delete to authenticated using (blocker = (select auth.uid()));
create policy "mutes read own" on public.mutes for select to authenticated using (muter = (select auth.uid()));
create policy "mutes delete own" on public.mutes for delete to authenticated using (muter = (select auth.uid()));

create or replace function private.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;
create or replace function private.is_muted(by_user uuid, target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mutes where muter = by_user and muted = target);
$$;

-- Block: record it, drop any friendship and their notifications about each other.
create or replace function public.block_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or p_user is null or p_user = me then return; end if;
  insert into public.blocks (blocker, blocked) values (me, p_user) on conflict do nothing;
  delete from public.mutes where muter = me and muted = p_user;
  delete from public.friendships
    where (requester = me and addressee = p_user) or (requester = p_user and addressee = me);
  delete from public.notifications
    where (user_id = me and actor_id = p_user) or (user_id = p_user and actor_id = me);
end $$;

create or replace function public.mute_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or p_user is null or p_user = me then return; end if;
  insert into public.mutes (muter, muted) values (me, p_user) on conflict do nothing;
end $$;

-- True when either of you has blocked the other (used to hide profiles and search results).
create or replace function public.blocked_either(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_blocked((select auth.uid()), p_user);
$$;

revoke all on function public.block_user(uuid), public.mute_user(uuid), public.blocked_either(uuid) from public, anon;
grant execute on function public.block_user(uuid), public.mute_user(uuid), public.blocked_either(uuid) to authenticated;

-- No friend requests across a block.
create or replace function private.block_guard_friendship() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_blocked(new.requester, new.addressee) then
    raise exception 'unable to send request';
  end if;
  return new;
end $$;
drop trigger if exists friendships_block_guard on public.friendships;
create trigger friendships_block_guard before insert on public.friendships
  for each row execute function private.block_guard_friendship();

-- Items: hidden across blocks, and from people you muted.
create or replace function private.can_view_item(item_owner uuid, item_source text, item_hidden boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) = item_owner
    or (
      not item_hidden
      and private.sharing_on(item_owner)
      and private.are_friends((select auth.uid()), item_owner)
      and not private.is_blocked((select auth.uid()), item_owner)
      and not private.is_muted((select auth.uid()), item_owner)
      and exists (
        select 1 from public.connections c
        where c.user_id = item_owner and c.source = item_source and not c.paused and c.verified_at is not null
          and (
            c.audience = 'friends'
            or (c.audience = 'close-friends' and exists (
              select 1 from public.close_friends cf
              where cf.owner_id = item_owner and cf.friend_id = (select auth.uid())
            ))
          )
      )
    );
$$;

-- Comments by someone you blocked (or who blocked you) disappear.
drop policy if exists "see comments on visible items" on public.comments;
create policy "see comments on visible items" on public.comments for select to authenticated
using (
  not private.is_blocked((select auth.uid()), user_id)
  and exists (select 1 from public.items i where i.id = comments.item_id and private.can_view_item(i.user_id, i.source, i.hidden))
);

-- Notifications: nothing from people you blocked or muted.
create or replace function private.notify_reaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  if tg_op = 'DELETE' then
    delete from public.notifications where type = 'reaction' and actor_id = old.user_id and item_id = old.item_id;
    return null;
  end if;
  select user_id into owner from public.items where id = new.item_id;
  if owner is null or owner = new.user_id then return null; end if;
  if private.is_blocked(owner, new.user_id) or private.is_muted(owner, new.user_id) then return null; end if;
  delete from public.notifications where type = 'reaction' and actor_id = new.user_id and item_id = new.item_id;
  insert into public.notifications (user_id, actor_id, type, item_id, emoji)
  values (owner, new.user_id, 'reaction', new.item_id, new.emoji);
  return null;
end $$;

create or replace function private.notify_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select user_id into owner from public.items where id = new.item_id;
  if owner is null or owner = new.user_id then return null; end if;
  if private.is_blocked(owner, new.user_id) or private.is_muted(owner, new.user_id) then return null; end if;
  insert into public.notifications (user_id, actor_id, type, item_id, detail)
  values (owner, new.user_id, 'comment', new.item_id, left(new.body, 120));
  return null;
end $$;

-- Search: privacy-respecting (no email), skips blocks both ways and un-onboarded accounts.
create or replace function public.search_people(p_q text, max_rows int default 20)
returns table (id uuid, handle text, display_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle, p.display_name, p.avatar_url
  from public.profiles p
  where (select auth.uid()) is not null
    and length(trim(p_q)) >= 2
    and p.id <> (select auth.uid())
    and p.onboarded
    and not private.is_blocked((select auth.uid()), p.id)
    and (p.handle ilike '%' || replace(replace(replace(lower(trim(p_q)), '\', ''), '%', ''), '_', '') || '%'
         or p.display_name ilike '%' || replace(replace(replace(trim(p_q), '\', ''), '%', ''), '_', '') || '%')
  order by (p.handle = lower(trim(p_q))) desc, p.handle
  limit least(greatest(max_rows, 1), 30);
$$;
revoke all on function public.search_people(text, int) from public, anon;
grant execute on function public.search_people(text, int) to authenticated;

-- People you may know: skip blocks.
create or replace function public.people_you_may_know(max_rows int default 12)
returns table (id uuid, handle text, display_name text, avatar_url text, mutual_count int)
language sql stable security definer set search_path = ''
as $$
  with me as (select auth.uid() as uid),
  my_friends as (
    select case when f.requester = me.uid then f.addressee else f.requester end as fid
    from public.friendships f, me
    where f.status = 'accepted' and (f.requester = me.uid or f.addressee = me.uid)
  ),
  candidates as (
    select case when f.requester = mf.fid then f.addressee else f.requester end as cid
    from public.friendships f
    join my_friends mf on (f.requester = mf.fid or f.addressee = mf.fid)
    where f.status = 'accepted'
  ),
  mutual as (select cid, count(*)::int as n from candidates group by cid)
  select p.id, p.handle, p.display_name, p.avatar_url, coalesce(m.n, 0) as mutual_count
  from public.profiles p
  cross join me
  left join mutual m on m.cid = p.id
  where me.uid is not null
    and p.onboarded
    and p.id <> me.uid
    and not private.is_blocked(me.uid, p.id)
    and not exists (
      select 1 from public.friendships x
      where (x.requester = me.uid and x.addressee = p.id) or (x.addressee = me.uid and x.requester = p.id)
    )
  order by coalesce(m.n, 0) desc, p.created_at desc
  limit least(greatest(max_rows, 1), 30);
$$;
