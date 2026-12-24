-- Definitions copied verbatim from the live database (2026-12-24) where the repo's migration files are older than what is live.
drop function if exists public.tapcap_numbers(uuid, text);
CREATE OR REPLACE FUNCTION public.tapcap_numbers(p_user uuid, p_tz text, p_from date DEFAULT NULL::date)
 RETURNS TABLE(day date, n integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d, rn from (
    select d, (row_number() over (order by d))::int as rn, bool_or(vis) as vis
    from (
      select (i.occurred_at at time zone p_tz)::date as d,
             (p_user = (select auth.uid()) or private.can_view_item(i.user_id, i.source, i.hidden)) as vis
      from public.items i
      where i.user_id = p_user
    ) x
    where p_from is null or d >= p_from
    group by d
  ) y
  where vis
  order by d;
$function$;
CREATE OR REPLACE FUNCTION private.are_friends(a uuid, b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
  );
$function$;
