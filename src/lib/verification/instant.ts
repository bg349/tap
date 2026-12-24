import "server-only";
import type { CodeSource } from "./config";

/**
 * Apps whose activity is public: typing the username links it straight away, marked Unverified and shown to friends only.
 * Proving ownership with a code stays available and earns the verified mark. Apps that link through a real sign-in
 * (Steam, Spotify) or a private key (Hevy, Wordle) are not here, and neither is Xbox (it has its own typed-gamertag link).
 */
export const INSTANT_SOURCES: readonly CodeSource[] = [
  "chesscom", "letterboxd", "lichess", "reddit", "duolingo", "github", "roblox", "anilist",
  "bluesky", "hackernews", "codeforces", "youtube", "listenbrainz", "mastodon",
];

/**
 * The single switch. Needs pending-sql/instant_link.sql to have been run first. Set INSTANT_LINK=1 in Vercel and redeploy to
 * turn it on; set it to 0 (or remove it) to turn it off. Turning it off undoes nothing: existing links stay and stay marked.
 */
export const instantLinkEnabled = () => process.env.INSTANT_LINK === "1";

export const isInstantSource = (s: string): boolean => instantLinkEnabled() && (INSTANT_SOURCES as readonly string[]).includes(s);
