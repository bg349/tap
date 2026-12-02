-- Allow AniList, YouTube, Bluesky, Hacker News, Codeforces, ListenBrainz and Mastodon as linkable apps. Safe to run more than once.
alter table public.connections drop constraint if exists connections_source_check;
alter table public.connections add constraint connections_source_check
  check (source in ('github','lastfm','steam','trakt','letterboxd','spotify','chesscom','strava','xbox','lichess','duolingo','reddit','twitch','roblox','anilist','bluesky','hackernews','codeforces','youtube','listenbrainz','mastodon'));

do $$ declare d text; begin
  select pg_get_functiondef('public.start_verification(text,text)'::regprocedure) into d;
  if position('anilist' in d) = 0 then
    d := replace(d, '''roblox''', '''roblox'',''anilist''');
  end if;
  if position('bluesky' in d) = 0 then
    d := replace(d, '''roblox''', '''roblox'',''bluesky'',''hackernews'',''codeforces'',''youtube''');
  end if;
  if position('listenbrainz' in d) = 0 then
    d := replace(d, '''roblox''', '''roblox'',''listenbrainz'',''mastodon''');
  end if;
  execute d;
end $$;
