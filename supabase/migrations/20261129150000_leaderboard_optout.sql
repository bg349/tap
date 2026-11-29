-- Opt out of friends' leaderboards. Hides you from other people's boards; your own board still shows you.
alter table public.profiles add column if not exists hide_from_leaderboards boolean not null default false;
