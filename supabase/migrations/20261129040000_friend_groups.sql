-- Friend groups: private circles ("Roommates") the owner builds from existing friends.
-- Only the owner can see or change a group; members are not told. Activity is still
-- governed by the existing items RLS, so a group never reveals more than the feed already does.

create table if not exists public.friend_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  created_at timestamptz not null default now()
);
create index if not exists friend_groups_owner_idx on public.friend_groups (owner_id);

create table if not exists public.friend_group_members (
  group_id uuid not null references public.friend_groups(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, friend_id)
);
create index if not exists friend_group_members_friend_idx on public.friend_group_members (friend_id);

alter table public.friend_groups enable row level security;
alter table public.friend_group_members enable row level security;
revoke all on public.friend_groups, public.friend_group_members from anon, authenticated;
grant select, insert, update, delete on public.friend_groups to authenticated;
grant select, insert, delete on public.friend_group_members to authenticated;

create policy "groups read own" on public.friend_groups for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "groups insert own" on public.friend_groups for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "groups update own" on public.friend_groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "groups delete own" on public.friend_groups for delete to authenticated
  using (owner_id = (select auth.uid()));

create or replace function private.owns_group(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friend_groups where id = g and owner_id = (select auth.uid()));
$$;

create policy "members read own groups" on public.friend_group_members for select to authenticated
  using (private.owns_group(group_id));
create policy "members delete own groups" on public.friend_group_members for delete to authenticated
  using (private.owns_group(group_id));
-- Only the owner, and only people who are currently accepted friends and not blocked.
create policy "members insert friends only" on public.friend_group_members for insert to authenticated
  with check (
    private.owns_group(group_id)
    and private.are_friends((select auth.uid()), friend_id)
    and not private.is_blocked((select auth.uid()), friend_id)
  );

-- Sensible caps: 10 groups per person, 50 members per group.
create or replace function private.friend_group_caps() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'friend_groups' then
    if (select count(*) from public.friend_groups where owner_id = new.owner_id) >= 10 then
      raise exception 'group limit reached';
    end if;
  else
    if (select count(*) from public.friend_group_members where group_id = new.group_id) >= 50 then
      raise exception 'member limit reached';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists friend_groups_cap on public.friend_groups;
create trigger friend_groups_cap before insert on public.friend_groups
  for each row execute function private.friend_group_caps();
drop trigger if exists friend_group_members_cap on public.friend_group_members;
create trigger friend_group_members_cap before insert on public.friend_group_members
  for each row execute function private.friend_group_caps();
