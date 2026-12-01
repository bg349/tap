-- Hevy workout sync. Each person links with their own Hevy API key, which proves the account is theirs.
-- The key lives in a private table that the public API cannot read; only Tap's server (CRON_SECRET) can.
-- Safe to run more than once.
alter table public.connections drop constraint if exists connections_source_check;
alter table public.connections add constraint connections_source_check
  check (source in ('github','lastfm','steam','trakt','letterboxd','spotify','chesscom','strava','xbox','lichess','duolingo','reddit','twitch','roblox','anilist','bluesky','hackernews','codeforces','youtube','hevy'));

create table if not exists private.connection_secrets (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  secret text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, source)
);
alter table private.connection_secrets enable row level security;

-- Disconnecting an app also forgets its key.
create or replace function private.forget_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.connection_secrets where user_id = old.user_id and source = old.source;
  return old;
end $$;
drop trigger if exists connections_forget_secret on public.connections;
create trigger connections_forget_secret after delete on public.connections
  for each row execute function private.forget_secret();

-- Link an account that is proven by a private key. Only the Tap server can call it, after Hevy accepted the key.
create or replace function public.link_with_secret(p_secret text, p_user uuid, p_source text, p_account text, p_token text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed'; end if;
  if p_source <> 'hevy' or btrim(p_account) = '' or length(p_account) > 64 or length(p_token) > 200 then return 'bad'; end if;
  perform set_config('tap.verifying', '1', true);
  insert into public.connections (user_id, source, external_username, audience, verified_at)
  values (p_user, p_source, btrim(p_account), 'friends', now())
  on conflict (user_id, source) do update
    set external_username = excluded.external_username, verified_at = now(), verify_code = null,
        verify_expires_at = null, last_synced_at = null, fail_count = 0, next_attempt_at = null;
  insert into private.connection_secrets (user_id, source, secret) values (p_user, p_source, p_token)
  on conflict (user_id, source) do update set secret = excluded.secret, updated_at = now();
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;

create or replace function public.get_connection_secret(p_secret text, p_user uuid, p_source text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare s text;
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed'; end if;
  select secret into s from private.connection_secrets where user_id = p_user and source = p_source;
  return s;
end $$;

grant execute on function public.link_with_secret(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.get_connection_secret(text, uuid, text) to anon, authenticated;
