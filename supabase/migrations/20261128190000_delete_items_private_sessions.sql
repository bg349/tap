-- 1) Delete single activity items (with a tombstone so sync never re-adds them)
-- 2) Private sessions: timed pause of all sharing; things that happen during it stay hidden afterwards.

create table if not exists public.deleted_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null,
  external_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, source, external_id)
);
alter table public.deleted_items enable row level security;
revoke all on public.deleted_items from anon, authenticated;

create table if not exists public.private_windows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null
);
create index if not exists private_windows_user_idx on public.private_windows (user_id, ends_at);
alter table public.private_windows enable row level security;
drop policy if exists "see own private windows" on public.private_windows;
create policy "see own private windows" on public.private_windows for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.private_windows from anon;
revoke insert, update, delete on public.private_windows from authenticated;

-- Sharing is on unless master-paused or inside an active private window.
create or replace function private.sharing_on(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not coalesce((select p.sharing_paused from public.profiles p where p.id = uid), false)
     and not exists (select 1 from public.private_windows w where w.user_id = uid and w.starts_at <= now() and now() < w.ends_at);
$$;

-- Block re-adding deleted items, and anything that happened inside a private window.
create or replace function private.items_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.deleted_items d where d.user_id = new.user_id and d.source = new.source and d.external_id = new.external_id) then
    return null;
  end if;
  if exists (select 1 from public.private_windows w where w.user_id = new.user_id and new.occurred_at >= w.starts_at and new.occurred_at < w.ends_at) then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists items_guard on public.items;
create trigger items_guard before insert on public.items for each row execute function private.items_guard();

create or replace function public.delete_my_item(p_item uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  select user_id, source, external_id into r from public.items where id = p_item and user_id = (select auth.uid());
  if not found then return false; end if;
  insert into public.deleted_items (user_id, source, external_id) values (r.user_id, r.source, r.external_id) on conflict do nothing;
  delete from public.items where id = p_item;
  return true;
end $$;
revoke all on function public.delete_my_item(uuid) from public, anon;
grant execute on function public.delete_my_item(uuid) to authenticated;

create or replace function public.start_private_session(p_minutes integer) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); e timestamptz;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 10080 then raise exception 'bad duration'; end if;
  update public.private_windows set ends_at = now() where user_id = uid and starts_at <= now() and now() < ends_at;
  e := now() + make_interval(mins => p_minutes);
  insert into public.private_windows (user_id, ends_at) values (uid, e);
  return e;
end $$;
revoke all on function public.start_private_session(integer) from public, anon;
grant execute on function public.start_private_session(integer) to authenticated;

create or replace function public.end_private_session() returns void
language sql security definer set search_path = '' as $$
  update public.private_windows set ends_at = now()
  where user_id = (select auth.uid()) and starts_at <= now() and now() < ends_at;
$$;
revoke all on function public.end_private_session() from public, anon;
grant execute on function public.end_private_session() to authenticated;
