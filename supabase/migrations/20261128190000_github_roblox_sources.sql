-- Allow GitHub and Roblox as code-verified sources. Safe to run more than once.
alter table public.connections drop constraint if exists connections_source_check;
alter table public.connections add constraint connections_source_check
  check (source in ('github','lastfm','steam','trakt','letterboxd','spotify','chesscom','strava','xbox','lichess','duolingo','reddit','twitch','roblox'));

do $$ declare d text; begin
  select pg_get_functiondef('public.start_verification(text,text)'::regprocedure) into d;
  if position('roblox' in d) = 0 then
    execute replace(d, '''reddit''', '''reddit'',''github'',''roblox''');
  end if;
end $$;
