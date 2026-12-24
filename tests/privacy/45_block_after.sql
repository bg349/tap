-- Blocking is complete (needs run_second.sql). O blocks F. K is another friend of O and must be untouched.
insert into auth.users select t.id(i) from generate_series(1,4) i on conflict do nothing;
insert into public.profiles (id, handle, display_name) select t.id(i), (array['owner','friend','stranger','closefriend'])[i], 'User ' || (array['owner','friend','stranger','closefriend'])[i] from generate_series(1,4) i on conflict do nothing;
create or replace function t.block_setup() returns void language plpgsql as $$
begin
  perform t.reset();
  perform set_config('session_replication_role', 'replica', true);
  delete from public.friend_groups;
  insert into public.friendships (requester, addressee, status) values (t.id(2), t.id(4), 'accepted');
  insert into public.close_friends values (t.id(1), t.id(2)), (t.id(2), t.id(1)), (t.id(1), t.id(4));
  insert into public.friend_groups (id, owner_id, name) values (t.id(5), t.id(1), 'O crew'), (t.id(6), t.id(2), 'F crew');
  insert into public.friend_group_members (group_id, friend_id) values (t.id(5), t.id(2)), (t.id(5), t.id(4)), (t.id(6), t.id(1)), (t.id(6), t.id(4));
  insert into public.reactions (item_id, user_id, emoji) values (t.id(9), t.id(4), '👍') on conflict do nothing;
  insert into public.comments (item_id, user_id, body) values (t.id(9), t.id(2), 'F comment before the block');
  delete from public.notifications;
  perform set_config('session_replication_role', 'origin', true);
end $$;

do $$
declare O text := '00000000-0000-0000-0000-000000000001'; F text := '00000000-0000-0000-0000-000000000002'; K text := '00000000-0000-0000-0000-000000000004';
begin
  perform t.block_setup();
  perform t.run_as(t.id(1), 'select public.block_user(''' || F || ''')');
  perform t.expect('block: close friends between the two are gone', (select count(*) from public.close_friends where t.id(1) in (owner_id, friend_id) and t.id(2) in (owner_id, friend_id)), 0);
  perform t.expect('block: the blocked person is out of the blocker''s circle', (select count(*) from public.friend_group_members where group_id = t.id(5) and friend_id = t.id(2)), 0);
  perform t.expect('block: the blocker''s circle keeps its other member', (select count(*) from public.friend_group_members where group_id = t.id(5) and friend_id = t.id(4)), 1);
  perform t.expect('block: blocker no longer shows in the blocked person''s own circle (they see nothing, are told nothing)', t.count_as(t.id(2), 'select count(*) from public.friend_group_members where group_id = ''' || t.id(6) || ''' and friend_id = ''' || O || ''''), 0);
  perform t.expect('block: blocked person''s circle still lists the others', t.count_as(t.id(2), 'select count(*) from public.friend_group_members where group_id = ''' || t.id(6) || ''' and friend_id = ''' || K || ''''), 1);
  perform t.expect('block: the circle row itself is not deleted from their circle', (select count(*) from public.friend_group_members where group_id = t.id(6) and friend_id = t.id(1)), 1);
  perform t.expect('block: O no longer sees F''s old reaction', t.count_as(t.id(1), 'select count(*) from public.reactions where user_id = ''' || F || ''''), 0);
  perform t.expect('block: O no longer sees F''s old comment', t.count_as(t.id(1), 'select count(*) from public.comments where user_id = ''' || F || ''''), 0);
  perform t.expect('block: O still sees K''s reaction', t.count_as(t.id(1), 'select count(*) from public.reactions where user_id = ''' || K || ''''), 1);
  perform t.expect('block: K still O''s close friend', (select count(*) from public.close_friends where owner_id = t.id(1) and friend_id = t.id(4)), 1);
  perform t.expect('block: K still sees O''s activity', t.count_as(t.id(4), 'select count(*) from public.items where user_id = ''' || O || ''''), 1);
  perform t.expect('block: nobody is notified of the block', (select count(*) from public.notifications), 0);
  perform t.expect('block: F cannot see O''s items', t.count_as(t.id(2), 'select count(*) from public.items where user_id = ''' || O || ''''), 0);

  -- Same, the other way round: F blocks O.
  perform t.block_setup();
  perform t.run_as(t.id(2), 'select public.block_user(''' || O || ''')');
  perform t.expect('F blocks O: close friends gone', (select count(*) from public.close_friends where t.id(1) in (owner_id, friend_id) and t.id(2) in (owner_id, friend_id)), 0);
  perform t.expect('F blocks O: F is out of nobody else''s circle but O''s circle row is hidden from O', t.count_as(t.id(1), 'select count(*) from public.friend_group_members where group_id = ''' || t.id(5) || ''' and friend_id = ''' || F || ''''), 0);
  perform t.expect('F blocks O: O''s circle still lists K', t.count_as(t.id(1), 'select count(*) from public.friend_group_members where group_id = ''' || t.id(5) || ''' and friend_id = ''' || K || ''''), 1);
  perform t.expect('F blocks O: O no longer sees F''s reaction', t.count_as(t.id(1), 'select count(*) from public.reactions where user_id = ''' || F || ''''), 0);
  perform t.expect('F blocks O: F''s own circle drops O', (select count(*) from public.friend_group_members where group_id = t.id(6) and friend_id = t.id(1)), 0);
end $$;
