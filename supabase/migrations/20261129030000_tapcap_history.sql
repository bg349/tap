-- How far back friends can browse your Tapcap archive. null = all time (the old behaviour).
alter table public.profiles add column if not exists tapcap_days smallint
  check (tapcap_days is null or tapcap_days in (1, 7, 30, 90));

-- The archive reads through this. The owner always sees everything; friends only get what
-- can_view_item allows AND that falls inside the owner's chosen window.
create or replace function public.tapcap_items(p_user uuid, p_since timestamptz)
returns table(id uuid, source text, kind text, title text, detail text, payload jsonb, occurred_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.source, i.kind, i.title, i.detail, i.payload, i.occurred_at
  from public.items i
  join public.profiles p on p.id = i.user_id
  where i.user_id = p_user
    and i.occurred_at >= p_since
    and (
      p_user = (select auth.uid())
      or (
        private.can_view_item(i.user_id, i.source, i.hidden)
        and (p.tapcap_days is null or i.occurred_at >= now() - make_interval(days => p.tapcap_days))
      )
    )
  order by i.occurred_at desc
  limit 3000;
$$;
revoke all on function public.tapcap_items(uuid, timestamptz) from public, anon;
grant execute on function public.tapcap_items(uuid, timestamptz) to authenticated;
