-- Sign-up funnel for Ben's private stats page (/admin/stats). Safe to run more than once.
-- Run this on its own in the Supabase SQL Editor. Until then the page simply hides the funnel block.
create or replace function public.admin_funnel()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from private.admins where user_id = auth.uid()) then
    raise exception 'not allowed';
  end if;
  with u as (
    select p.id, p.onboarded, p.created_at,
      exists (select 1 from public.connections c where c.user_id = p.id) as linked,
      exists (select 1 from public.connections c where c.user_id = p.id and c.verified_at is not null) as verified,
      (select min(i.created_at) from public.items i where i.user_id = p.id) as first_item,
      (select min(f.created_at) from public.friendships f
        where f.status = 'accepted' and (f.requester = p.id or f.addressee = p.id)) as first_friend
    from public.profiles p
  )
  select jsonb_build_object(
    'signed_up', count(*),
    'onboarded', count(*) filter (where onboarded),
    'linked', count(*) filter (where linked),
    'verified', count(*) filter (where verified),
    'first_item', count(*) filter (where first_item is not null),
    'first_friend', count(*) filter (where first_friend is not null),
    'linked_no_item', count(*) filter (where linked and first_item is null),
    'median_min_to_item', (select round((percentile_cont(0.5) within group (order by extract(epoch from (first_item - created_at)) / 60))::numeric) from u where first_item is not null),
    'median_min_to_friend', (select round((percentile_cont(0.5) within group (order by extract(epoch from (first_friend - created_at)) / 60))::numeric) from u where first_friend is not null)
  ) into r from u;
  return r;
end $$;

revoke all on function public.admin_funnel() from public, anon;
grant execute on function public.admin_funnel() to authenticated;
