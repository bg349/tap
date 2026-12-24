select 'FAIL' as r, name, got, want from t.results where not ok order by name;
select count(*) as checks, count(*) filter (where not ok) as failed from t.results \gset
\echo :checks privacy checks, :failed failed
do $$ begin if exists (select 1 from t.results where not ok) then raise exception 'privacy checks failed'; end if; end $$;
