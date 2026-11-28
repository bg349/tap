-- Web push: subscriptions, per-type preferences, comment notifications, and a trigger that asks the site to send pushes.
-- The shared secret is copied from the existing tap-sync cron job (the same CRON_SECRET the site already uses).

-- 1. Subscriptions (one row per browser/device). Written only through push_subscribe().
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push subs read own" on public.push_subscriptions;
create policy "push subs read own" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "push subs delete own" on public.push_subscriptions;
create policy "push subs delete own" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_subscriptions from anon, authenticated;
grant select (id, endpoint, created_at), delete on public.push_subscriptions to authenticated;

create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in'; end if;
  if char_length(p_endpoint) > 1000 or p_endpoint !~ '^https://' then raise exception 'bad endpoint'; end if;
  if (select count(*) from public.push_subscriptions where user_id = uid and endpoint <> p_endpoint) >= 10 then
    raise exception 'too many devices';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (uid, p_endpoint, p_p256dh, p_auth, left(p_ua, 200))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
revoke all on function public.push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;

-- 2. Per-type preferences (default: everything on once push is enabled).
create table if not exists public.push_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  friend_request boolean not null default true,
  friend_accepted boolean not null default true,
  reaction boolean not null default true,
  comment boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.push_prefs enable row level security;
drop policy if exists "push prefs own" on public.push_prefs;
create policy "push prefs own" on public.push_prefs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.push_prefs from anon, authenticated;
grant select, insert, update on public.push_prefs to authenticated;

-- 3. Comment notifications.
alter table public.notifications add column if not exists detail text;
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('friend_request', 'friend_accepted', 'reaction', 'comment'));

create or replace function private.notify_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select user_id into owner from public.items where id = new.item_id;
  if owner is null or owner = new.user_id then return null; end if;
  insert into public.notifications (user_id, actor_id, type, item_id, detail)
  values (owner, new.user_id, 'comment', new.item_id, left(new.body, 120));
  return null;
end $$;
drop trigger if exists notify_comment on public.comments;
create trigger notify_comment after insert on public.comments
  for each row execute function private.notify_comment();

-- 4. Sender config + secret-gated functions the site uses to deliver pushes.
create table if not exists private.push_config (
  id int primary key default 1 check (id = 1),
  url text not null,
  secret text not null
);
insert into private.push_config (id, url, secret)
select 1, 'https://tap-rouge-five.vercel.app/api/push/send', substring(command from 'Bearer ([^'']+)')
from cron.job where jobname = 'tap-sync' and substring(command from 'Bearer ([^'']+)') is not null
on conflict (id) do update set url = excluded.url, secret = excluded.secret;

-- VAPID keypair lives only in the database; the site generates it on first use.
create table if not exists private.push_vapid (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null
);
create or replace function public.push_vapid(p_secret text) returns table (public_key text, private_key text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.push_ok(p_secret) then raise exception 'not allowed'; end if;
  return query select v.public_key, v.private_key from private.push_vapid v where v.id = 1;
end $$;
create or replace function public.push_vapid_set(p_secret text, p_public text, p_private text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.push_ok(p_secret) then raise exception 'not allowed'; end if;
  insert into private.push_vapid (id, public_key, private_key) values (1, p_public, p_private) on conflict (id) do nothing;
end $$;
create or replace function public.push_public_key() returns text
language sql stable security definer set search_path = '' as $$
  select public_key from private.push_vapid where id = 1;
$$;
grant execute on function public.push_vapid(text), public.push_vapid_set(text, text, text), public.push_public_key() to anon, authenticated;

create or replace function private.push_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.push_config where secret = coalesce(p_secret, ''));
$$;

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
            else false end;
end $$;

create or replace function public.push_remove(p_secret text, p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.push_ok(p_secret) then raise exception 'not allowed'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
end $$;
grant execute on function public.push_targets(text, uuid), public.push_remove(text, text) to anon, authenticated;

-- 5. After every new notification, ask the site to send the push. Never blocks or fails the original action.
create extension if not exists pg_net;
create or replace function private.push_on_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cfg record;
begin
  if not exists (select 1 from public.push_subscriptions where user_id = new.user_id) then return null; end if;
  select * into cfg from private.push_config where id = 1;
  if cfg.url is null then return null; end if;
  perform net.http_post(
    url := cfg.url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || cfg.secret),
    body := jsonb_build_object('id', new.id),
    timeout_milliseconds := 5000
  );
  return null;
exception when others then
  return null;
end $$;
drop trigger if exists push_on_notification on public.notifications;
create trigger push_on_notification after insert on public.notifications
  for each row execute function private.push_on_notification();
