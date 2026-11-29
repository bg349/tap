// Shared by comments, captions, bios and display names. Mirrored by private.has_profanity in the database
// (supabase/migrations/20261129010000_bio_profanity_display_names.sql). Keep the two in step.
const BAD =
  /(^|[^a-z])(fuck\w*|f+u+c+k+\w*|shit\w*|bitch\w*|cunt\w*|asshole\w*|bastard\w*|dick(head)?s?|pussy|whore\w*|slut\w*|nigg\w*|fag(got)?s?|retard\w*|twat\w*|wank\w*|bullshit)([^a-z]|$)/;

// Same words with repeated letters squashed (biiitch, fuuuck, shiiit), so they match after run-squashing.
const BAD_SQUASHED =
  /(^|[^a-z])(fuk\w*|shit\w*|bitch\w*|cunt\w*|ashole\w*|whore\w*|slut\w*|nig(er|a)\w*|pusy|fagot\w*|retard\w*|twat\w*|wank\w*)([^a-z]|$)/;

const LOOKALIKES: Record<string, string> = {
  а: "a", е: "e", о: "o", р: "p", с: "c", х: "x", у: "y", і: "i", ѕ: "s", ј: "j", ӏ: "l",
  α: "a", ε: "e", ο: "o", ρ: "p", ι: "i", υ: "u", κ: "k",
};
const LEET: Record<string, string> = { "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "$": "s", "@": "a", "!": "i", "7": "t", "8": "b" };

function base(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ​-‏⁠﻿­]/g, "") // accents, zero-width and soft hyphens
    .toLowerCase()
    .replace(/[Ѐ-ӿͰ-Ͽ]/g, (c) => LOOKALIKES[c] ?? c);
}

/** "b i t c h", "b.i.t.c.h", "b-i-t-c-h": glue single letters that are separated by single symbols/spaces. */
function glueSpelledOut(s: string): string {
  return s.replace(/(?:^|[^a-z])((?:[a-z][\s._\-*+|/\\~,]+){2,}[a-z])(?=[^a-z]|$)/g, (m, run: string) =>
    m.replace(run, " " + run.replace(/[\s._\-*+|/\\~,]+/g, "") + " "),
  );
}

export function hasProfanity(text: string): boolean {
  if (!text) return false;
  const b = base(text);
  const variants = new Set<string>();
  for (const withLeet of [b, b.replace(/[013458$@!7]/g, (c) => LEET[c] ?? c), b.replace(/1/g, "i").replace(/[03458$@!7]/g, (c) => LEET[c] ?? c)]) {
    variants.add(withLeet);
    variants.add(glueSpelledOut(withLeet));
  }
  for (const v of variants) {
    if (BAD.test(v)) return true;
    if (BAD_SQUASHED.test(v.replace(/([a-z])\1+/g, "$1"))) return true;
  }
  return false;
}

/** Number of letters (any alphabet) in a name; emoji, digits and symbols don't count. */
export function letterCount(text: string): number {
  return (text.match(/\p{L}/gu) ?? []).length;
}

export const DISPLAY_NAME_MIN_LETTERS = 3;

/** A friendly problem with a display name (emoji welcome, but it needs real letters too), or null. */
export function displayNameProblem(raw: string): string | null {
  const name = raw.trim();
  if (name.length < 1 || name.length > 40) return "Display name should be 1 to 40 characters.";
  if (letterCount(name) < DISPLAY_NAME_MIN_LETTERS) {
    return `Add at least ${DISPLAY_NAME_MIN_LETTERS} letters to your name. Emoji are fine alongside them.`;
  }
  if (hasProfanity(name)) return "Please keep your name friendly: that has language we don't allow.";
  return null;
}

export function bioProblem(raw: string): string | null {
  const bio = raw.trim();
  if (bio.length > 160) return "Keep your bio to 160 characters.";
  if (hasProfanity(bio)) return "Please keep your bio friendly: that has language we don't allow.";
  return null;
}
