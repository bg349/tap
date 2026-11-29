-- 1) Smarter profanity check (accents, spaced-out letters, repeated letters, leetspeak), mirrors src/lib/social/profanity.ts.
create or replace function private.has_profanity(t text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  s text;
  v text;
  variants text[];
  bad text := '(^|[^a-z])(fuck\w*|f+u+c+k+\w*|shit\w*|bitch\w*|cunt\w*|asshole\w*|bastard\w*|dick(head)?s?|pussy|whore\w*|slut\w*|nigg\w*|fag(got)?s?|retard\w*|twat\w*|wank\w*|bullshit)([^a-z]|$)';
  badsq text := '(^|[^a-z])(fuk\w*|shit\w*|bitch\w*|cunt\w*|ashole\w*|whore\w*|slut\w*|nig(er|a)\w*|pusy|fagot\w*|retard\w*|twat\w*|wank\w*)([^a-z]|$)';
begin
  if t is null or t = '' then return false; end if;
  s := lower(translate(t, 'àáâãäåèéêëìíîïòóôõöùúûüýÿñçÀÁÂÃÄÅÈÉÊËÌÍÎÏÒÓÔÕÖÙÚÛÜÝÑÇ', 'aaaaaaeeeeiiiiooooouuuuyyncAAAAAAEEEEIIIIOOOOOUUUUYNC'));
  s := regexp_replace(s, '[​-‏⁠﻿­]', '', 'g');
  s := translate(s, 'аеорсхуіѕј', 'aeopcxyisj');
  variants := array[s, translate(s, '01345$@!78', 'oleassaitb'), translate(s, '01345$@!78', 'oieassaitb')];
  foreach v in array variants loop
    v := lower(v);
    -- glue spelled-out words like "b i t c h" or "b.i.t.c.h"
    v := regexp_replace(v, '(^|[^a-z])((?:[a-z][\s._*+|/~,-]+){2,}[a-z])(?=[^a-z]|$)', '\1 \2 ', 'g');
    if v ~ bad then return true; end if;
    if regexp_replace(v, '(.)\1+', '\1', 'g') ~ badsq then return true; end if;
  end loop;
  return false;
end $$;

-- 2) Enforce on profiles: bios and display names can't be profane; display names need 3+ letters (emoji OK alongside).
create or replace function private.profiles_text_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.bio is distinct from old.bio) and private.has_profanity(coalesce(new.bio, '')) then
    raise exception 'Please keep your bio friendly: that has language we don''t allow.' using errcode = 'P0001';
  end if;
  if (tg_op = 'INSERT' or new.display_name is distinct from old.display_name) then
    if private.has_profanity(coalesce(new.display_name, '')) then
      raise exception 'Please keep your name friendly: that has language we don''t allow.' using errcode = 'P0001';
    end if;
    if char_length(regexp_replace(coalesce(new.display_name, ''), '[^[:alpha:]]', '', 'g')) < 3 then
      raise exception 'Add at least 3 letters to your name. Emoji are fine alongside them.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists profiles_text_rules on public.profiles;
create trigger profiles_text_rules before insert or update of bio, display_name on public.profiles
for each row execute function private.profiles_text_rules();

-- 3) Clean up what's already there: hide bad bios, and replace unusable display names with the @handle.
update public.profiles set bio = '' where bio is not null and private.has_profanity(bio);
update public.profiles set display_name = handle
where private.has_profanity(display_name)
   or char_length(regexp_replace(display_name, '[^[:alpha:]]', '', 'g')) < 3;
