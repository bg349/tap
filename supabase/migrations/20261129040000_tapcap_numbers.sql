-- TapCap numbers: "TapCap No. N" is a person's own Nth TapCap, i.e. the Nth distinct day (in the
-- viewer's time zone) they have had activity. Computed from existing history, so everyone's number
-- is already sensible. Friends only get days they are allowed to see, but the numbering counts all days.
create or replace function public.tapcap_numbers(p_user uuid, p_tz text)
returns table(day date, n int)
language sql stable security definer set search_path = '' as $$
  select d, rn from (
    select d, (row_number() over (order by d))::int as rn, bool_or(vis) as vis
    from (
      select (i.occurred_at at time zone p_tz)::date as d,
             (p_user = (select auth.uid()) or private.can_view_item(i.user_id, i.source, i.hidden)) as vis
      from public.items i
      where i.user_id = p_user
    ) x
    group by d
  ) y
  where vis
  order by d;
$$;
revoke all on function public.tapcap_numbers(uuid, text) from public, anon;
grant execute on function public.tapcap_numbers(uuid, text) to authenticated;
