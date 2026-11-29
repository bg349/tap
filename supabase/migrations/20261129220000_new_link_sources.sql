-- Allow Bluesky, Hacker News, Codeforces and YouTube as code-verified sources. Safe to run more than once.
-- Also covers AniList, so this file works whether or not anilist_source.sql has been run.
alter table public.connections drop constraint if exists connections_source_check;
alter table public.connections add constraint connections_source_check
  check (source in ('github','lastfm','steam','trakt','letterboxd','spotify','chesscom','strava','xbox','lichess','duolingo','reddit','twitch','roblox','anilist','bluesky','hackernews','codeforces','youtube'));

do $$ declare d text; begin
  select pg_get_functiondef('public.start_verification(text,text)'::regprocedure) into d;
  if position('anilist' in d) = 0 then
    d := replace(d, '''roblox''', '''roblox'',''anilist''');
  end if;
  if position('bluesky' in d) = 0 then
    d := replace(d, '''roblox''', '''roblox'',''bluesky'',''hackernews'',''codeforces'',''youtube''');
  end if;
  execute d;
end $$;
