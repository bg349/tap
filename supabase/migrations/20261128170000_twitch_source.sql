-- Allow Twitch as a code-verified source (channel "About" bio holds the one-time code).
-- Safe to run more than once.
alter table public.connections drop constraint if exists connections_source_check;
alter table public.connections add constraint connections_source_check
  check (source in ('github','lastfm','steam','trakt','letterboxd','spotify','chesscom','strava','xbox','lichess','duolingo','reddit','twitch'));

do $$ declare d text; begin
  select pg_get_functiondef('public.start_verification(text,text)'::regprocedure) into d;
  if position('twitch' in d) = 0 then
    execute replace(d, '''reddit''', '''reddit'',''twitch''');
  end if;
end $$;
