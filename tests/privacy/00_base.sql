-- Throwaway stand-in for the parts of Supabase that Tap's privacy rules sit on.
-- Tables and policies copy the LIVE database (read on 2026-12-24); the functions come from supabase/migrations.
create schema if not exists extensions; create extension if not exists pgcrypto schema extensions;
create schema if not exists auth; create schema if not exists private;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create table auth.users (id uuid primary key);
grant usage on schema public, private, auth, extensions to anon, authenticated;
alter default privileges in schema public grant all on tables to authenticated;

create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, handle text not null, display_name text not null default '', avatar_url text, bio text not null default '', created_at timestamptz not null default now(), onboarded boolean not null default true, sharing_paused boolean not null default false);
create table public.connections (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, source text not null, external_username text, audience text not null default 'only-me', paused boolean not null default false, last_synced_at timestamptz, created_at timestamptz not null default now(), fail_count int not null default 0, next_attempt_at timestamptz, verified_at timestamptz, verify_code text, verify_expires_at timestamptz, unique (user_id, source), check (audience in ('only-me','friends','close-friends')));
create table public.items (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, source text not null, external_id text not null, kind text not null, title text not null, detail text, payload jsonb not null default '{}', occurred_at timestamptz not null, hidden boolean not null default false, created_at timestamptz not null default now(), unique (user_id, source, external_id));
create table public.friendships (id uuid primary key default gen_random_uuid(), requester uuid not null references public.profiles(id) on delete cascade, addressee uuid not null references public.profiles(id) on delete cascade, status text not null default 'pending', created_at timestamptz not null default now());
create table public.close_friends (owner_id uuid not null references public.profiles(id) on delete cascade, friend_id uuid not null references public.profiles(id) on delete cascade);
create table public.reactions (item_id uuid not null references public.items(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, emoji text not null, created_at timestamptz not null default now(), primary key (item_id, user_id));
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, actor_id uuid not null references public.profiles(id) on delete cascade, type text not null, friendship_id uuid, item_id uuid references public.items(id) on delete cascade, emoji text, read_at timestamptz, created_at timestamptz not null default now(), detail text);

create or replace function private.are_friends(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted' and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a)));
$$;

create publication supabase_realtime;
-- Placeholder only: the real rule (from supabase/migrations) replaces it before any test runs.
create or replace function private.can_view_item(item_owner uuid, item_source text, item_hidden boolean) returns boolean language sql stable as $$ select false $$;
