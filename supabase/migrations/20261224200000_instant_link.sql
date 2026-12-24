-- =====================================================================================================
-- Tap: instant app linking (type your username, it links; proving ownership is an optional upgrade).
-- RUN ORDER: run pending-sql/run_this_once.sql FIRST (and see "ALL DONE"), THEN this file.
-- HOW: Supabase > SQL Editor > New query > paste ALL of this > Run. Safe to run twice. All-or-nothing.
-- AFTER IT RUNS: the app switches itself on when you set INSTANT_LINK=1 in Vercel and redeploy.
--   To switch it off again set INSTANT_LINK=0 (or remove it) and redeploy. Nothing is undone:
--   already-linked accounts stay linked and stay marked "Unverified" to friends.
--
-- Rules this enforces in the database (not only in the pages):
--  * A link made without a code is stored with unproven = true. Friends see it only if audience is Friends
--    (or Close friends). There is no wider audience anywhere in Tap.
--  * Only the Tap server (it knows CRON_SECRET) can create such a link, so nobody can write one from the browser.
--  * An unproven link can never take an account that someone has verified ("taken").
--  * When a person verifies an account, every unproven link to that same account (other people's) is removed,
--    with the items it produced. Verified always wins.
--  * People cannot flip the unproven flag themselves (the guard trigger keeps it).
--  * Links that stalled before tonight (verified_at empty) are untouched and stay hidden until their owner acts.
-- =====================================================================================================
begin;

-- 1) The flag.
alter table public.connections add column if not exists unproven boolean not null default false;

-- 2) One verified owner per account: only proven links count. Unproven claims may overlap.
drop index if exists public.connections_verified_account_key;
create unique index connections_verified_account_key
  on public.connections (source, lower(external_username))
  where verified_at is not null and not unproven;

-- 3) Nobody but Tap's own functions can write the flag.
create or replace function private.guard_connection() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('tap.verifying', true), '') = '1' then return new; end if;
  if tg_op = 'INSERT' then
    new.verified_at := null; new.verify_code := null; new.verify_expires_at := null; new.unproven := false;
  else
    new.verified_at := old.verified_at;
    new.verify_code := old.verify_code;
    new.verify_expires_at := old.verify_expires_at;
    new.unproven := old.unproven;
    if new.external_username is distinct from old.external_username then
      new.verified_at := null; new.verify_code := null; new.verify_expires_at := null; new.unproven := false;
    end if;
  end if;
  return new;
end $$;

-- 4) Link by username (server only). Returns ok | verified | taken | bad.
create or replace function public.claim_account(p_secret text, p_user uuid, p_source text, p_account text)
returns text language plpgsql security definer set search_path = '' as $$
declare acct text := lower(btrim(p_account)); cur public.connections;
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed'; end if;
  if p_source not in ('chesscom','letterboxd','lichess','reddit','duolingo','github','roblox','anilist','bluesky',
                      'hackernews','codeforces','youtube','listenbrainz','mastodon') then
    return 'bad';
  end if;
  if acct = '' or length(acct) > 64 then return 'bad'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then return 'bad'; end if;
  -- A verified owner (someone else) always wins.
  if exists (select 1 from public.connections c
             where c.source = p_source and lower(c.external_username) = acct and c.user_id <> p_user
               and c.verified_at is not null and not c.unproven) then
    return 'taken';
  end if;
  perform set_config('tap.verifying', '1', true);
  select * into cur from public.connections where user_id = p_user and source = p_source;
  if found and lower(coalesce(cur.external_username, '')) = acct and cur.verified_at is not null then
    return case when cur.unproven then 'ok' else 'verified' end;   -- nothing to change
  end if;
  if found then
    -- A different account than before: its old activity must not stay attached to the new one.
    delete from public.items where user_id = p_user and source = p_source;
  end if;
  insert into public.connections (user_id, source, external_username, audience, verified_at, unproven)
  values (p_user, p_source, acct, 'friends', now(), true)
  on conflict (user_id, source) do update
    set external_username = excluded.external_username, audience = 'friends', verified_at = now(), unproven = true,
        verify_code = null, verify_expires_at = null, last_synced_at = null, fail_count = 0, next_attempt_at = null;
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;
revoke all on function public.claim_account(text, uuid, text, text) from public;
grant execute on function public.claim_account(text, uuid, text, text) to anon, authenticated;

-- 5) Start the optional proof on a link you already have (does NOT hide the link while the code is pending).
create or replace function public.begin_proof(p_source text)
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); code text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.connections where user_id = uid and source = p_source and unproven and verified_at is not null) then
    return null;
  end if;
  loop
    code := 'TAP-' || (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 4))
         || '-' || (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 4));
    exit when not exists (select 1 from public.connections where verify_code = code);
  end loop;
  perform set_config('tap.verifying', '1', true);
  update public.connections set verify_code = code, verify_expires_at = now() + interval '30 minutes'
  where user_id = uid and source = p_source;
  return code;
end $$;
revoke all on function public.begin_proof(text) from public, anon;
grant execute on function public.begin_proof(text) to authenticated;

-- 6) Verifying: same as before, plus: the link becomes proven and other people's unproven claims on the same account go.
create or replace function public.finish_verification(p_secret text, p_user uuid, p_source text, p_account text, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare acct text := lower(btrim(p_account)); row_ public.connections;
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed'; end if;
  perform set_config('tap.verifying', '1', true);
  if p_source = 'steam' then
    if acct !~ '^7656[0-9]{13}$' then return 'bad'; end if;
    insert into public.connections (user_id, source, external_username, audience, verified_at, unproven)
    values (p_user, 'steam', acct, 'only-me', now(), false)
    on conflict (user_id, source) do update
      set external_username = excluded.external_username, verified_at = now(), unproven = false, verify_code = null,
          verify_expires_at = null, last_synced_at = null, fail_count = 0, next_attempt_at = null;
    return 'ok';
  end if;
  select * into row_ from public.connections where user_id = p_user and source = p_source;
  if not found or row_.verify_code is null or row_.verify_code <> p_code
     or lower(row_.external_username) <> acct or row_.verify_expires_at < now() then
    return 'expired';
  end if;
  if p_source <> 'xbox' then   -- Xbox links are typed on purpose (first one keeps it), so they never displace anyone
    delete from public.items i using public.connections c
      where c.source = p_source and lower(c.external_username) = acct and c.user_id <> p_user and c.unproven
        and i.user_id = c.user_id and i.source = c.source;
    delete from public.connections c
      where c.source = p_source and lower(c.external_username) = acct and c.user_id <> p_user and c.unproven;
  end if;
  update public.connections set verified_at = now(), unproven = false, verify_code = null, verify_expires_at = null,
         last_synced_at = null, fail_count = 0, next_attempt_at = null
  where id = row_.id;
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;
grant execute on function public.finish_verification(text, uuid, text, text, text) to anon, authenticated;

-- 7) Which of these people's apps are unverified, as seen by me (me or my friends only), so the app can mark them.
create or replace function public.unverified_sources(p_users uuid[])
returns table(user_id uuid, source text)
language sql stable security definer set search_path = '' as $$
  select c.user_id, c.source
  from public.connections c
  where c.user_id = any (p_users[1:200]) and c.unproven and c.verified_at is not null
    and (c.user_id = (select auth.uid()) or private.are_friends((select auth.uid()), c.user_id));
$$;
revoke all on function public.unverified_sources(uuid[]) from public, anon;
grant execute on function public.unverified_sources(uuid[]) to authenticated;

-- 8) Counts and suggestions only count proven links (typed, unproven links are not "verified").
do $$ declare d text; begin
  if to_regprocedure('public.admin_stats_more()') is not null then
    select pg_get_functiondef('public.admin_stats_more()'::regprocedure) into d;
    if position('not unproven' in d) = 0 and position('from public.connections where verified_at is not null' in d) > 0 then
      execute replace(d, 'from public.connections where verified_at is not null', 'from public.connections where verified_at is not null and not unproven');
    end if;
  end if;
  -- Only exists if pending suggestions_shared_apps.sql was ever run; keeps it from suggesting people by unproven apps.
  if to_regprocedure('public.people_you_may_know_v2(integer)') is not null then
    select pg_get_functiondef('public.people_you_may_know_v2(integer)'::regprocedure) into d;
    if position('not c.unproven' in d) = 0 then
      execute replace(d, 'c.verified_at is not null', 'c.verified_at is not null and not c.unproven');
    end if;
  end if;
end $$;

-- Self-check: if anything is wrong the whole run is undone.
do $$
declare bad text := '';
begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='connections' and column_name='unproven') then bad := bad || ' column'; end if;
  if pg_get_functiondef('public.finish_verification(text,uuid,text,text,text)'::regprocedure) not like '%unproven%' then bad := bad || ' finish_verification'; end if;
  if pg_get_functiondef('private.guard_connection()'::regprocedure) not like '%unproven%' then bad := bad || ' guard'; end if;
  if not exists (select 1 from pg_indexes where indexname='connections_verified_account_key' and indexdef like '%unproven%') then bad := bad || ' index'; end if;
  if to_regprocedure('public.admin_stats_more()') is not null
     and pg_get_functiondef('public.admin_stats_more()'::regprocedure) like '%verified_at is not null)%' then bad := bad || ' admin_count'; end if;
  if has_function_privilege('anon', 'public.begin_proof(text)', 'execute') then bad := bad || ' begin_proof_anon'; end if;
  if bad <> '' then raise exception 'instant_link self-check failed:%', bad; end if;
end $$;
commit;

select 'ALL DONE' as result;
