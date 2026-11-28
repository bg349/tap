-- The connections.source CHECK predates xbox/lichess/duolingo/reddit, so linking them failed on insert.
alter table public.connections drop constraint if exists connections_source_check;
alter table public.connections add constraint connections_source_check
  check (source in ('github','lastfm','steam','trakt','letterboxd','spotify','chesscom','strava','xbox','lichess','duolingo','reddit'));
