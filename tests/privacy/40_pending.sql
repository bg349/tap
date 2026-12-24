-- Promises that only hold AFTER Ben runs run_this_once.sql and run_second.sql. The functions are cut straight out of those files.
alter table public.profiles add column if not exists tapcap_days smallint check (tapcap_days is null or tapcap_days in (1, 7, 30, 90));
insert into auth.users select t.id(1) on conflict do nothing;
insert into public.profiles (id, handle, display_name) select t.id(1), 'owner', 'User owner' on conflict do nothing;

do $$
declare O text := '00000000-0000-0000-0000-000000000001'; F text := '00000000-0000-0000-0000-000000000002';
begin
  -- TapCap archive function (friends' replay)
  perform t.reset();
  insert into public.items (user_id, source, external_id, kind, title, occurred_at) values (t.id(1), 'chesscom', 'old', 'game', 'Old game', now() - interval '3 days');
  perform t.expect('tapcap_items: friend sees both days by default', t.count_as(t.id(2), 'select count(*) from public.tapcap_items(''' || O || ''', now() - interval ''30 days'')'), 2);
  perform t.run_as(t.id(1), 'update public.profiles set tapcap_days = 1 where id = ''' || O || '''');
  perform t.expect('tapcap_items: "today only" cuts what a friend can replay', t.count_as(t.id(2), 'select count(*) from public.tapcap_items(''' || O || ''', now() - interval ''30 days'')'), 1);
  perform t.expect('tapcap_items: owner still replays everything', t.count_as(t.id(1), 'select count(*) from public.tapcap_items(''' || O || ''', now() - interval ''30 days'')'), 2);
  perform t.expect('tapcap_items: stranger gets nothing', t.count_as(t.id(3), 'select count(*) from public.tapcap_items(''' || O || ''', now() - interval ''30 days'')'), 0);
  perform t.run_as(t.id(1), 'update public.profiles set tapcap_days = null where id = ''' || O || '''');
  perform t.run_as(t.id(1), 'update public.connections set audience = ''only-me''');
  perform t.expect('tapcap_items: Only me', t.count_as(t.id(2), 'select count(*) from public.tapcap_items(''' || O || ''', now() - interval ''30 days'')'), 0);
  perform t.run_as(t.id(1), 'update public.connections set audience = ''friends'', paused = true');
  perform t.expect('tapcap_items: paused', t.count_as(t.id(2), 'select count(*) from public.tapcap_items(''' || O || ''', now() - interval ''30 days'')'), 0);
  perform t.run_as(t.id(1), 'update public.connections set paused = false');
  perform t.run_as(t.id(1), 'select public.block_user(''' || F || ''')');
  perform t.expect('tapcap_items: blocked', t.count_as(t.id(2), 'select count(*) from public.tapcap_items(''' || O || ''', now() - interval ''30 days'')'), 0);

  -- Comment threads never reach someone who can no longer see the post.
  perform t.reset();
  insert into public.friendships (requester, addressee, status) values (t.id(2), t.id(4), 'accepted');
  insert into public.comments (item_id, user_id, body) values (t.id(9), t.id(4), 'K was here');
  perform t.run_as(t.id(1), 'delete from public.friendships where ''' || O || ''' in (requester, addressee) and ''00000000-0000-0000-0000-000000000004'' in (requester, addressee)');
  delete from public.notifications;
  insert into public.comments (item_id, user_id, body) values (t.id(9), t.id(2), 'F says more');
  perform t.expect('thread: owner is told', (select count(*) from public.notifications where user_id = t.id(1) and type = 'comment'), 1);
  perform t.expect('thread: K, unfriended by owner, is NOT told', (select count(*) from public.notifications where user_id = t.id(4)), 0);
  perform t.reset();
  update public.connections set audience = 'only-me';
  insert into public.friendships (requester, addressee, status) values (t.id(2), t.id(4), 'accepted');
  insert into public.comments (item_id, user_id, body) values (t.id(9), t.id(4), 'K early');
  delete from public.notifications;
  insert into public.comments (item_id, user_id, body) values (t.id(9), t.id(2), 'F later');
  perform t.expect('thread: after Only me nobody but the owner is told', (select count(*) from public.notifications where user_id <> t.id(1)), 0);
end $$;

