-- Security pass 2026-12-24 (part 1: safe to run while the old code is live).

-- 1. Least privilege. The browser/API roles never need TRUNCATE, TRIGGER or REFERENCES, and the
--    signed-out role (anon) must not touch reports or captions at all.
revoke all on public.item_captions, public.reports from anon;
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
revoke select, update, delete on public.reports from authenticated;

-- 2. Nobody can edit the text, numbers or links of their own feed items: only hide/unhide them.
--    (New items are written by the server through the secret-gated functions.)
revoke update on public.items from authenticated;
revoke update (user_id, source, external_id, kind, title, detail, payload, occurred_at, created_at, id) on public.items from authenticated;
grant update (hidden) on public.items to authenticated;

-- 3. start_verification needs a signed-in user anyway.
revoke execute on function public.start_verification(text, text) from anon;

-- 4. Harassment guards.
create table if not exists private.friend_request_log (
  requester uuid not null references public.profiles(id) on delete cascade,
  addressee uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists friend_request_log_idx on private.friend_request_log (requester, addressee, at);
alter table private.friend_request_log enable row level security;

create or replace function private.limit_friend_requests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.friendships where requester = new.requester and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'too many friend requests, try again later' using errcode = 'P0001';
  end if;
  -- Asking the same person again and again (decline, ask, decline...) is harassment: two asks a week.
  if (select count(*) from private.friend_request_log where requester = new.requester and addressee = new.addressee
        and at > now() - interval '7 days') >= 2 then
    raise exception 'You already asked this person recently. Try again in a few days.' using errcode = 'P0001';
  end if;
  insert into private.friend_request_log (requester, addressee) values (new.requester, new.addressee);
  return new;
end $$;

create table if not exists private.reaction_log (
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists reaction_log_idx on private.reaction_log (user_id, at);
alter table private.reaction_log enable row level security;

create or replace function private.reactions_rate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.reaction_log where user_id = new.user_id and at < now() - interval '1 hour';
  if (select count(*) from private.reaction_log where user_id = new.user_id and at > now() - interval '1 minute') >= 10
     or (select count(*) from private.reaction_log where user_id = new.user_id) >= 100 then
    raise exception 'Slow down: too many reactions, try again in a minute.' using errcode = 'P0001';
  end if;
  insert into private.reaction_log (user_id) values (new.user_id);
  return new;
end $$;

drop trigger if exists reactions_rate on public.reactions;
create trigger reactions_rate before insert or update on public.reactions
  for each row execute function private.reactions_rate();
