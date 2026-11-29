-- Captions: a short note (max 140 chars) the owner adds to one of their own taps.
-- Visible to exactly the people who can see the tap (blocks, mutes, private sessions, audience all respected).
create table if not exists public.item_captions (
  item_id uuid primary key references public.items(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 140),
  updated_at timestamptz not null default now()
);
create index if not exists item_captions_user_idx on public.item_captions (user_id, updated_at desc);

alter table public.item_captions enable row level security;

drop policy if exists "see captions on visible items" on public.item_captions;
create policy "see captions on visible items" on public.item_captions for select to authenticated
using (
  (select auth.uid()) = user_id
  or exists (select 1 from public.items i where i.id = item_captions.item_id and private.can_view_item(i.user_id, i.source, i.hidden))
);

drop policy if exists "caption my own items" on public.item_captions;
create policy "caption my own items" on public.item_captions for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.items i where i.id = item_captions.item_id and i.user_id = (select auth.uid()))
);

drop policy if exists "edit my captions" on public.item_captions;
create policy "edit my captions" on public.item_captions for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "delete my captions" on public.item_captions;
create policy "delete my captions" on public.item_captions for delete to authenticated
using ((select auth.uid()) = user_id);
