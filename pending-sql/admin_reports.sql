-- Lets Ben read and close reports on his private stats page (/admin/stats). Safe to run more than once.
-- Run this on its own in the Supabase SQL Editor. Until then the page still shows the open-report count
-- and tells you to use:  select * from public.open_reports;
create or replace function public.admin_reports()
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
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) into r from (
    select rp.id, rp.created_at, rp.reason, rp.details,
           reporter.handle as reporter, reported.handle as reported,
           c.body as comment,
           (select count(*) from public.reports o where o.reported_id = rp.reported_id and o.status = 'open') as open_against
    from public.reports rp
    join public.profiles reporter on reporter.id = rp.reporter_id
    join public.profiles reported on reported.id = rp.reported_id
    left join public.comments c on c.id = rp.comment_id
    where rp.status = 'open'
    order by rp.created_at desc
    limit 50
  ) x;
  return r;
end $$;

create or replace function public.admin_close_report(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from private.admins where user_id = auth.uid()) then
    raise exception 'not allowed';
  end if;
  if p_status not in ('reviewed', 'dismissed') then raise exception 'bad status'; end if;
  update public.reports set status = p_status where id = p_id and status = 'open';
end $$;

revoke all on function public.admin_reports() from public, anon;
revoke all on function public.admin_close_report(uuid, text) from public, anon;
grant execute on function public.admin_reports() to authenticated;
grant execute on function public.admin_close_report(uuid, text) to authenticated;
