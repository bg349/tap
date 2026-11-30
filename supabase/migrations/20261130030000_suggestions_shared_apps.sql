-- People you may know, v2: also rank by apps you both have linked.
-- Only app TYPES are returned (never account names), and only for people whose
-- verified, unpaused links exist and who are not hiding via sharing pause / private window.
-- The v1 function stays in place; the app falls back to it if this one is missing.
create or replace function public.people_you_may_know_v2(max_rows int default 12)
returns table (id uuid, handle text, display_name text, avatar_url text, mutual_count int, shared_sources text[])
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
  mutual as (select cid, count(*)::int as n from candidates group by cid),
  my_sources as (
    select distinct c.source from public.connections c, me
    where c.user_id = me.uid and c.verified_at is not null and not c.paused
  ),
  shared as (
    select c.user_id as uid, array_agg(distinct c.source order by c.source) as srcs
    from public.connections c
    join my_sources s on s.source = c.source
    where c.verified_at is not null and not c.paused and private.sharing_on(c.user_id)
    group by c.user_id
  )
  select p.id, p.handle, p.display_name, p.avatar_url, coalesce(m.n, 0) as mutual_count,
         coalesce(sh.srcs, '{}'::text[]) as shared_sources
  from public.profiles p
  cross join me
  left join mutual m on m.cid = p.id
  left join shared sh on sh.uid = p.id
  where me.uid is not null
    and p.onboarded
    and p.id <> me.uid
    and not private.is_blocked(me.uid, p.id)
    and not exists (
      select 1 from public.friendships x
      where (x.requester = me.uid and x.addressee = p.id) or (x.addressee = me.uid and x.requester = p.id)
    )
  order by (coalesce(m.n, 0) * 3 + coalesce(cardinality(sh.srcs), 0)) desc, p.created_at desc
  limit least(greatest(max_rows, 1), 30);
$$;

revoke all on function public.people_you_may_know_v2(int) from public, anon;
grant execute on function public.people_you_may_know_v2(int) to authenticated;
