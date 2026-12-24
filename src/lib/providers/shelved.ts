/** Providers switched off for now. Code and user data are kept. Remove an id here to bring it back. */
/** Bluesky, Hacker News and Codeforces stay hidden until their database support is installed (pending-sql/new_links.sql); set EXTRA_LINKS_ENABLED=1 afterwards. */
const EXTRA_LINKS = ["bluesky", "youtube", "listenbrainz", "mastodon"];
export const SHELVED_SOURCES: readonly string[] = ["reddit", "github", ...(process.env.EXTRA_LINKS_ENABLED === "1" ? [] : EXTRA_LINKS),
  // Ben (2 Dec): anime and coding apps are off for now, whatever any setting says. Existing links stay in the
  // database untouched; to bring one back, remove it from this line.
  "anilist", "hackernews", "codeforces",
  // Ben (24 Dec): YouTube only shows uploads, which few friends post. Hidden until liked videos (needs Google sign-in) exist.
  "youtube",
  // Last.fm now needs a paid (Pro) API key, so it is off until LASTFM_ENABLED=1.
  ...(process.env.LASTFM_ENABLED === "1" ? [] : ["lastfm"])];
export const isShelved = (id: string) => SHELVED_SOURCES.includes(id);
/** PostgREST `in` list for `.not("source", "in", SHELVED_IN)`. */
export const SHELVED_IN = `(${SHELVED_SOURCES.join(",")})`;
