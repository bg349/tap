-- Allow Duolingo as a code-verified source (profile Bio holds the one-time code).
-- Patches the live function in place so it keeps whatever other sources are already allowed.
do $$ declare d text; begin
  select pg_get_functiondef('public.start_verification(text,text)'::regprocedure) into d;
  if position('duolingo' in d) = 0 then
    execute replace(d, 'not in (''chesscom''', 'not in (''duolingo'',''chesscom''');
  end if;
end $$;
