-- Privacy scenarios. O = the owner, F = O's friend, S = a stranger, K = a close friend of O. Every row says what a person can SEE.
create schema if not exists t;
create table if not exists t.results (name text primary key, ok boolean not null, got text, want text);

create or replace function t.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true); set role authenticated; end $$;
create or replace function t.back() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claim.sub', '', true); end $$;
create or replace function t.count_as(u uuid, q text) returns bigint language plpgsql as $$
declare n bigint; begin perform t.as_user(u); execute q into n; perform t.back(); return n; exception when others then perform t.back(); raise; end $$;
create or replace function t.run_as(u uuid, q text) returns void language plpgsql as $$
begin perform t.as_user(u); execute q; perform t.back(); exception when others then perform t.back(); raise; end $$;
create or replace function t.expect(n text, got bigint, want bigint) returns void language sql as $$
  insert into t.results values (coalesce(nullif(current_setting('t.phase', true), ''), 'today') || ' | ' || n, got = want, got::text, want::text) on conflict (name) do update set ok = excluded.ok, got = excluded.got; $$;
create or replace function t.id(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-00000000000' || n)::uuid $$;
grant usage on schema t to authenticated;

insert into auth.users select t.id(i) from generate_series(1,4) i on conflict do nothing;
insert into public.profiles (id, handle, display_name) select t.id(i), (array['owner','friend','stranger','closefriend'])[i], 'User ' || (array['owner','friend','stranger','closefriend'])[i] from generate_series(1,4) i on conflict do nothing;

create or replace function t.reset() returns void language plpgsql as $$
begin
  perform set_config('session_replication_role', 'replica', true); -- seed rows directly: skip rate limits and link guards (they are not what is being tested)
  delete from public.private_windows; delete from public.deleted_items; delete from public.blocks; delete from public.mutes;
  delete from public.close_friends; delete from public.friendships; delete from public.items; delete from public.connections;
  delete from public.notifications; delete from public.reactions; delete from public.comments; delete from public.item_captions; delete from public.friend_group_members; update public.profiles set sharing_paused = false;
  insert into public.friendships (requester, addressee, status) values (t.id(1), t.id(2), 'accepted'), (t.id(4), t.id(1), 'accepted');
  insert into public.connections (user_id, source, external_username, audience, verified_at) values (t.id(1), 'chesscom', 'owner', 'friends', now());
  insert into public.items (id, user_id, source, external_id, kind, title, occurred_at) values (t.id(9), t.id(1), 'chesscom', 'g1', 'game', 'Won a game', now());
  insert into public.reactions (item_id, user_id, emoji) values (t.id(9), t.id(2), '🔥');
  perform set_config('session_replication_role', 'origin', true);
end $$;

create or replace function t.chk(label text, f_items bigint, s_items bigint, o_items bigint default 1, f_apps bigint default null) returns void language plpgsql as $$
declare o text := '''' || t.id(1) || '''';
begin
  perform t.expect(label || ': F sees items', t.count_as(t.id(2), 'select count(*) from public.items where user_id = ' || o), f_items);
  perform t.expect(label || ': S sees items', t.count_as(t.id(3), 'select count(*) from public.items where user_id = ' || o), s_items);
  perform t.expect(label || ': O still sees own items', t.count_as(t.id(1), 'select count(*) from public.items where user_id = ' || o), o_items);
  perform t.expect(label || ': F sees linked-app list', t.count_as(t.id(2), 'select count(*) from public.profile_linked_apps(' || o || ')'), coalesce(f_apps, f_items));
  perform t.expect(label || ': F sees TapCap day numbers', t.count_as(t.id(2), 'select count(*) from public.tapcap_numbers(' || o || ', ''UTC'')'), f_items);
  perform t.expect(label || ': F sees reactions on it', t.count_as(t.id(2), 'select count(*) from public.reactions where item_id = ''' || t.id(9) || ''''), f_items);
  perform t.expect(label || ': S sees linked-app list', t.count_as(t.id(3), 'select count(*) from public.profile_linked_apps(' || o || ')'), 0);
end $$;

do $$
declare O text := '00000000-0000-0000-0000-000000000001'; F text := '00000000-0000-0000-0000-000000000002'; K text := '00000000-0000-0000-0000-000000000004';
begin
  perform t.reset(); perform t.chk('baseline (friends)', 1, 0);

  perform t.reset(); perform t.run_as(t.id(1), 'update public.connections set audience = ''only-me'' where source = ''chesscom''');
  perform t.chk('Only me', 0, 0);

  perform t.reset(); perform t.run_as(t.id(1), 'update public.connections set paused = true where source = ''chesscom''');
  perform t.chk('app paused', 0, 0);

  perform t.reset(); perform t.run_as(t.id(1), 'update public.profiles set sharing_paused = true where id = ''' || O || '''');
  perform t.chk('master pause', 0, 0);

  perform t.reset(); perform t.run_as(t.id(1), 'select public.start_private_session(60)');
  perform t.chk('private session', 0, 0);
  insert into public.items (user_id, source, external_id, kind, title, occurred_at) values (t.id(1), 'chesscom', 'during', 'game', 'During the session', now());
  perform t.expect('private session: activity during it is never stored', (select count(*) from public.items where external_id = 'during'), 0);
  perform t.run_as(t.id(1), 'select public.end_private_session()');
  perform t.expect('private session: still not stored after it ends', (select count(*) from public.items where external_id = 'during'), 0);

  perform t.reset(); perform t.run_as(t.id(1), 'delete from public.connections where source = ''chesscom''');
  perform t.chk('unlinked (connection gone, items kept)', 0, 0);
  perform t.reset(); perform t.run_as(t.id(1), 'delete from public.connections where source = ''chesscom''');
  perform t.run_as(t.id(1), 'delete from public.items where source = ''chesscom''');
  perform t.chk('unlinked (as the app does it)', 0, 0, 0);

  perform t.reset(); perform set_config('session_replication_role', 'replica', true); update public.connections set verified_at = null; perform set_config('session_replication_role', 'origin', true);
  perform t.chk('not verified', 0, 0);

  perform t.reset(); perform t.run_as(t.id(2), 'delete from public.friendships where ''' || O || ''' in (requester, addressee)');
  perform t.chk('unfriended by F', 0, 0);
  perform t.reset(); perform t.run_as(t.id(1), 'delete from public.friendships where requester = ''' || O || ''' and addressee = ''' || F || '''');
  perform t.chk('unfriended by O', 0, 0);

  perform t.reset(); perform t.run_as(t.id(1), 'select public.block_user(''' || F || ''')');
  perform t.chk('O blocked F', 0, 0);
  perform t.reset(); perform t.run_as(t.id(2), 'select public.block_user(''' || O || ''')');
  perform t.chk('F blocked O', 0, 0);

  perform t.reset(); perform t.run_as(t.id(2), 'select public.mute_user(''' || O || ''')');
  -- Muting only hides O from F's own feed; F is still O's friend, so the app list on the profile is unchanged (O's choice, not F's).
  perform t.chk('F muted O', 0, 0, 1, 1);

  perform t.reset(); perform t.run_as(t.id(1), 'update public.items set hidden = true');
  perform t.expect('hidden item: F sees items', t.count_as(t.id(2), 'select count(*) from public.items'), 0);
  perform t.expect('hidden item: F sees reactions on it', t.count_as(t.id(2), 'select count(*) from public.reactions'), 0);
  perform t.expect('hidden item: F sees TapCap day numbers', t.count_as(t.id(2), 'select count(*) from public.tapcap_numbers(''' || O || ''', ''UTC'')'), 0);

  perform t.reset(); perform t.run_as(t.id(1), 'update public.connections set audience = ''close-friends''');
  perform t.run_as(t.id(1), 'insert into public.close_friends values (''' || O || ''', ''' || K || ''')');
  perform t.expect('close friends: ordinary friend F sees nothing', t.count_as(t.id(2), 'select count(*) from public.items'), 0);
  perform t.expect('close friends: close friend K sees it', t.count_as(t.id(4), 'select count(*) from public.items'), 1);
  perform t.expect('close friends: F sees no linked apps', t.count_as(t.id(2), 'select count(*) from public.profile_linked_apps(''' || O || ''')'), 0);

  perform t.reset(); delete from public.friendships where requester = t.id(1) and addressee = t.id(2); insert into public.friendships (requester, addressee) values (t.id(2), t.id(1));
  perform t.chk('pending request only', 0, 0);

  perform t.reset();
  perform t.expect('F cannot read O connections', t.count_as(t.id(2), 'select count(*) from public.connections'), 0);
  perform t.run_as(t.id(2), 'update public.connections set audience = ''friends'', paused = false');
  perform t.run_as(t.id(2), 'update public.profiles set sharing_paused = false where id = ''' || O || '''');
  perform t.expect('F cannot loosen O audience', (select count(*) from public.connections where audience = 'friends'), 1);

  perform t.reset();
  insert into public.items (id, user_id, source, external_id, kind, title, occurred_at) values (t.id(8), t.id(2), 'chesscom', 'f1', 'game', 'F game', now());
  insert into public.reactions (item_id, user_id, emoji) values (t.id(8), t.id(1), '👍');
  insert into public.notifications (user_id, actor_id, type) values (t.id(2), t.id(1), 'friend_accepted'), (t.id(1), t.id(2), 'reaction');
  delete from auth.users where id = t.id(1);
  perform t.expect('deleted account: profile gone', (select count(*) from public.profiles where id = t.id(1)), 0);
  perform t.expect('deleted account: items gone', (select count(*) from public.items where user_id = t.id(1)), 0);
  perform t.expect('deleted account: connections gone', (select count(*) from public.connections where user_id = t.id(1)), 0);
  perform t.expect('deleted account: friendships gone', (select count(*) from public.friendships where t.id(1) in (requester, addressee)), 0);
  perform t.expect('deleted account: reactions they gave gone', (select count(*) from public.reactions where user_id = t.id(1)), 0);
  perform t.expect('deleted account: notifications about them gone', (select count(*) from public.notifications where t.id(1) in (user_id, actor_id)), 0);
  perform t.expect('deleted account: F can find no profile', t.count_as(t.id(2), 'select count(*) from public.profiles where id = ''' || O || ''''), 0);
end $$;

-- (the verdict is printed by whichever file runs last)
