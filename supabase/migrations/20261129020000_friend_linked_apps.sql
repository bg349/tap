-- Which apps a person has linked, as seen by a friend on their profile.
-- Mirrors can_view_item: friends only, verified, not paused, sharing on, audience respected, no blocks.
-- Returns only the app id and public account name. Never tokens or private data.
create or replace function public.profile_linked_apps(p_user uuid)
returns table(source text, external_username text)
language sql stable security definer set search_path = '' as $$
  select c.source, c.external_username
  from public.connections c
  where c.user_id = p_user
    and c.external_username is not null
    and c.verified_at is not null
    and not c.paused
    and (
      p_user = (select auth.uid())
      or (
        private.sharing_on(p_user)
        and private.are_friends((select auth.uid()), p_user)
        and not private.is_blocked((select auth.uid()), p_user)
        and (
          c.audience = 'friends'
          or (c.audience = 'close-friends' and exists (
            select 1 from public.close_friends cf
            where cf.owner_id = p_user and cf.friend_id = (select auth.uid())
          ))
        )
      )
    )
  order by c.source;
$$;

revoke all on function public.profile_linked_apps(uuid) from public, anon;
grant execute on function public.profile_linked_apps(uuid) to authenticated;
