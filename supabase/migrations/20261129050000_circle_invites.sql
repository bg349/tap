-- Circle invite links. One active link per circle (regenerating replaces it, revoking deletes it).
-- Joining never auto-friends: a new person becomes the owner's pending friend, and is added to the
-- circle the moment the owner accepts. Already-friends are added straight away.

create table if not exists public.circle_invites (
  circle_id uuid primary key references public.friend_groups(id) on delete cascade,
  token text not null unique,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.circle_join_requests (
  circle_id uuid not null references public.friend_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index if not exists circle_join_requests_user_idx on public.circle_join_requests (user_id);

alter table public.circle_invites enable row level security;
alter table public.circle_join_requests enable row level security;
revoke all on public.circle_invites, public.circle_join_requests from anon, authenticated;
grant select on public.circle_invites to authenticated;
create policy "invite read own circle" on public.circle_invites for select to authenticated
  using (private.owns_group(circle_id));

-- Owner: create or replace the link. p_days null = never expires.
create or replace function public.circle_invite_create(p_circle uuid, p_days int default 7) returns text
language plpgsql security definer set search_path = '' as $$
declare t text := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
begin
  if not private.owns_group(p_circle) then raise exception 'not your circle'; end if;
  insert into public.circle_invites (circle_id, token, expires_at)
  values (p_circle, t, case when p_days is null then null else now() + make_interval(days => least(greatest(p_days, 1), 90)) end)
  on conflict (circle_id) do update set token = excluded.token, expires_at = excluded.expires_at, created_at = now();
  return t;
end $$;

create or replace function public.circle_invite_revoke(p_circle uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.owns_group(p_circle) then raise exception 'not your circle'; end if;
  delete from public.circle_invites where circle_id = p_circle;
  delete from public.circle_join_requests where circle_id = p_circle;
end $$;

-- What a signed-out visitor sees: circle name and the owner's name/photo only.
create or replace function public.circle_invite_preview(p_token text)
returns table (circle_name text, owner_handle text, owner_name text, owner_avatar text)
language sql stable security definer set search_path = '' as $$
  select g.name, p.handle, p.display_name, p.avatar_url
  from public.circle_invites i
  join public.friend_groups g on g.id = i.circle_id
  join public.profiles p on p.id = g.owner_id and p.onboarded
  where i.token = p_token and (i.expires_at is null or i.expires_at > now())
  limit 1;
$$;

-- Join through a link. Returns: joined | requested | member | invalid | blocked | full | self
create or replace function public.circle_invite_redeem(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c uuid; owner uuid; f public.friendships%rowtype;
begin
  if me is null then return 'invalid'; end if;
  select i.circle_id, g.owner_id into c, owner
  from public.circle_invites i join public.friend_groups g on g.id = i.circle_id
  where i.token = p_token and (i.expires_at is null or i.expires_at > now());
  if c is null then return 'invalid'; end if;
  if owner = me then return 'self'; end if;
  if private.is_blocked(me, owner) then return 'blocked'; end if;
  if exists (select 1 from public.friend_group_members where group_id = c and friend_id = me) then return 'member'; end if;
  if (select count(*) from public.friend_group_members where group_id = c)
     + (select count(*) from public.circle_join_requests where circle_id = c) >= 50 then return 'full'; end if;

  select * into f from public.friendships
    where (requester = me and addressee = owner) or (requester = owner and addressee = me) limit 1;
  if f.id is null then
    insert into public.friendships (requester, addressee, status) values (me, owner, 'pending');
  elsif f.status = 'pending' and f.requester = owner then
    update public.friendships set status = 'accepted' where id = f.id;  -- they already asked me: accept
    f.status := 'accepted';
  end if;

  if f.status = 'accepted' then
    insert into public.friend_group_members (group_id, friend_id) values (c, me) on conflict do nothing;
    return 'joined';
  end if;
  insert into public.circle_join_requests (circle_id, user_id) values (c, me) on conflict do nothing;
  return 'requested';
end $$;

revoke all on function public.circle_invite_create(uuid, int), public.circle_invite_revoke(uuid), public.circle_invite_redeem(text) from public, anon;
grant execute on function public.circle_invite_create(uuid, int), public.circle_invite_revoke(uuid), public.circle_invite_redeem(text) to authenticated;
revoke all on function public.circle_invite_preview(text) from public;
grant execute on function public.circle_invite_preview(text) to anon, authenticated;

-- When the owner accepts the friend request, finish the pending joins. If the friendship
-- ends (declined, unfriended, blocked) the pending joins are dropped.
create or replace function private.circle_join_followup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.circle_join_requests r using public.friend_groups g
      where r.circle_id = g.id and ((g.owner_id = old.requester and r.user_id = old.addressee)
                                 or (g.owner_id = old.addressee and r.user_id = old.requester));
    return old;
  end if;
  if new.status = 'accepted' then
    insert into public.friend_group_members (group_id, friend_id)
      select r.circle_id, r.user_id from public.circle_join_requests r
      join public.friend_groups g on g.id = r.circle_id
      where g.owner_id = new.addressee and r.user_id = new.requester
      on conflict do nothing;
    delete from public.circle_join_requests r using public.friend_groups g
      where r.circle_id = g.id and g.owner_id = new.addressee and r.user_id = new.requester;
  end if;
  return new;
end $$;
drop trigger if exists friendships_circle_followup on public.friendships;
create trigger friendships_circle_followup after insert or update of status or delete on public.friendships
  for each row execute function private.circle_join_followup();
