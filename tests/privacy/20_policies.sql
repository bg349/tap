alter table public.profiles enable row level security; alter table public.connections enable row level security;
alter table public.items enable row level security; alter table public.friendships enable row level security;
alter table public.close_friends enable row level security; alter table public.reactions enable row level security;
alter table public.notifications enable row level security;
create policy "profiles readable by signed-in users" on public.profiles for select to authenticated using (true);
create policy "own profile update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "manage own connections" on public.connections for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "view allowed items" on public.items for select to authenticated using (private.can_view_item(user_id, source, hidden));
create policy "owner can hide or unhide items" on public.items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner can delete items" on public.items for delete to authenticated using ((select auth.uid()) = user_id);
create policy "see own friendships" on public.friendships for select to authenticated using ((select auth.uid()) = requester or (select auth.uid()) = addressee);
create policy "remove friendship" on public.friendships for delete to authenticated using ((select auth.uid()) = requester or (select auth.uid()) = addressee);
create policy "accept friend request" on public.friendships for update to authenticated using ((select auth.uid()) = addressee) with check ((select auth.uid()) = addressee);
create policy "send friend request" on public.friendships for insert to authenticated with check ((select auth.uid()) = requester and status = 'pending');
create policy "manage own close friends" on public.close_friends for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id and private.are_friends(owner_id, friend_id));
create policy "see reactions on visible items" on public.reactions for select to authenticated using (exists (select 1 from public.items i where i.id = reactions.item_id and private.can_view_item(i.user_id, i.source, i.hidden)));
create policy "react to visible items" on public.reactions for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.items i where i.id = reactions.item_id and private.can_view_item(i.user_id, i.source, i.hidden)));
create policy "notifications read own" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
-- The trigger that turns a comment into a notification (live: notify_comment, AFTER INSERT on comments).
drop trigger if exists notify_comment on public.comments;
create trigger notify_comment after insert on public.comments for each row execute function private.notify_comment();
-- Reactions: same idea (live: notify_reaction).
