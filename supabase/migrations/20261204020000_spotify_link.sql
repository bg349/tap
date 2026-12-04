-- Let link_with_secret also link Spotify (the refresh token is stored as the secret).
create or replace function public.link_with_secret(p_secret text, p_user uuid, p_source text, p_account text, p_token text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.cron_ok(p_secret) then raise exception 'not allowed'; end if;
  if p_source not in ('hevy','spotify') or btrim(p_account) = '' or length(p_account) > 64 or length(p_token) > 400 then return 'bad'; end if;
  perform set_config('tap.verifying', '1', true);
  insert into public.connections (user_id, source, external_username, audience, verified_at)
  values (p_user, p_source, btrim(p_account), 'friends', now())
  on conflict (user_id, source) do update
    set external_username = excluded.external_username, verified_at = now(), verify_code = null,
        verify_expires_at = null, last_synced_at = null, fail_count = 0, next_attempt_at = null;
  insert into private.connection_secrets (user_id, source, secret) values (p_user, p_source, p_token)
  on conflict (user_id, source) do update set secret = excluded.secret, updated_at = now();
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;
