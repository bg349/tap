-- Owner-only site stats. Only users listed in private.admins can call admin_stats().
create table if not exists private.admins (user_id uuid primary key references auth.users(id) on delete cascade);

create or replace function public.admin_stats()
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
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'onboarded', (select count(*) from public.profiles where onboarded),
    'new_24h', (select count(*) from public.profiles where created_at > now() - interval '1 day'),
    'new_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'signups_by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d::date, 'n', coalesce(c.n,0)) order by d)
      from generate_series(current_date - 29, current_date, '1 day') d
      left join (select created_at::date as dy, count(*) n from public.profiles group by 1) c on c.dy = d::date), '[]'),
    'active_by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d::date, 'n', coalesce(c.n,0)) order by d)
      from generate_series(current_date - 29, current_date, '1 day') d
      left join (select last_sign_in_at::date as dy, count(*) n from auth.users group by 1) c on c.dy = d::date), '[]'),
    'dau', (select count(distinct user_id) from public.items where created_at > now() - interval '1 day'),
    'wau', (select count(distinct user_id) from public.items where created_at > now() - interval '7 days'),
    'mau', (select count(distinct user_id) from public.items where created_at > now() - interval '30 days'),
    'signed_in_24h', (select count(*) from auth.users where last_sign_in_at > now() - interval '1 day'),
    'signed_in_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'apps', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'n', n) order by n desc)
      from (select source, count(*) n from public.connections group by 1) s), '[]'),
    'connections', (select count(*) from public.connections),
    'items_total', (select count(*) from public.items),
    'items_24h', (select count(*) from public.items where created_at > now() - interval '1 day'),
    'friendships', (select count(*) from public.friendships where status = 'accepted'),
    'friend_pending', (select count(*) from public.friendships where status <> 'accepted'),
    'reactions', (select count(*) from public.reactions),
    'comments', (select count(*) from public.comments),
    'reports_open', (select count(*) from public.reports where status = 'open'),
    'push_subs', (select count(*) from public.push_subscriptions),
    'push_users', (select count(distinct user_id) from public.push_subscriptions),
    'recent_users', coalesce((select jsonb_agg(jsonb_build_object('handle', handle, 'name', display_name, 'at', created_at))
      from (select handle, display_name, created_at from public.profiles order by created_at desc limit 8) u), '[]')
  ) into r;
  return r;
end $$;

revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- More owner-only stats.
create or replace function public.admin_stats_more()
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
  select jsonb_build_object(
    'items_by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d::date, 'n', coalesce(c.n,0)) order by d)
      from generate_series(current_date - 29, current_date, '1 day') d
      left join (select created_at::date as dy, count(*) n from public.items group by 1) c on c.dy = d::date), '[]'),
    'reactions_by_day', coalesce((select jsonb_agg(jsonb_build_object('day', d::date, 'n', coalesce(c.n,0)) order by d)
      from generate_series(current_date - 29, current_date, '1 day') d
      left join (select created_at::date as dy, count(*) n from public.reactions group by 1) c on c.dy = d::date), '[]'),
    'items_by_source_7d', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'n', n) order by n desc)
      from (select source, count(*) n from public.items where created_at > now() - interval '7 days' group by 1) s), '[]'),
    'top_posters_7d', coalesce((select jsonb_agg(jsonb_build_object('handle', handle, 'n', n) order by n desc)
      from (select p.handle, count(*) n from public.items i join public.profiles p on p.id = i.user_id
            where i.created_at > now() - interval '7 days' group by 1 order by 2 desc limit 5) s), '[]'),
    'top_emojis', coalesce((select jsonb_agg(jsonb_build_object('emoji', emoji, 'n', n) order by n desc)
      from (select emoji, count(*) n from public.reactions group by 1 order by 2 desc limit 6) s), '[]'),
    'with_app', (select count(distinct user_id) from public.connections),
    'with_friend', (select count(distinct u) from (select requester u from public.friendships where status = 'accepted'
                    union select addressee from public.friendships where status = 'accepted') f),
    'paused_conns', (select count(*) from public.connections where paused),
    'verified_conns', (select count(*) from public.connections where verified_at is not null),
    'failing_conns', (select count(*) from public.connections where fail_count > 0),
    'sharing_paused', (select count(*) from public.profiles where sharing_paused),
    'groups', (select count(*) from public.friend_groups),
    'notifications_7d', (select count(*) from public.notifications where created_at > now() - interval '7 days'),
    'reports_total', (select count(*) from public.reports),
    'retained', (select count(distinct i.user_id) from public.items i join public.profiles p on p.id = i.user_id
                 where p.created_at < now() - interval '7 days' and i.created_at > now() - interval '7 days'),
    'older_than_7d', (select count(*) from public.profiles where created_at < now() - interval '7 days')
  ) into r;
  return r;
end $$;

revoke all on function public.admin_stats_more() from public, anon;
grant execute on function public.admin_stats_more() to authenticated;
