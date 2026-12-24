import { chesscom } from "./chesscom";
import { steam } from "./steam";
import { lastfm } from "./lastfm";
import { letterboxd } from "./letterboxd";
import { xbox } from "./xbox";
import { lichess } from "./lichess";
import { reddit } from "./reddit";
import { twitch } from "./twitch";
import { github } from "./github";
import { roblox } from "./roblox";
import { duolingo } from "./duolingo";
import { anilist } from "./anilist";
import { bluesky } from "./bluesky";
import { hackernews } from "./hackernews";
import { codeforces } from "./codeforces";
import { youtube } from "./youtube";
import { listenbrainz } from "./listenbrainz";
import { mastodon } from "./mastodon";
import { hevy, hevyEnabled } from "./hevy";
import { wordle, wordleEnabled } from "./wordle";
import { spotify, spotifyEnabled } from "./spotify";
import type { Provider, UpcomingProvider } from "./types";
import { isShelved } from "./shelved";

/** Live integrations, in the order they appear on a profile. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const providers: Provider<any>[] = [chesscom, steam, lastfm, letterboxd, xbox, lichess, duolingo, reddit, twitch, github, roblox, anilist, bluesky, hackernews, codeforces, youtube, listenbrainz, mastodon, hevy, wordle, spotify].filter((p) => !isShelved(p.id) && (p.id !== "hevy" || hevyEnabled()) && (p.id !== "wordle" || wordleEnabled()) && (p.id !== "spotify" || spotifyEnabled()));

/** Shown on the link screen as "coming soon". */
// Strava is left out on purpose: its API terms forbid showing one person's data to other people.
export const upcoming: UpcomingProvider[] = [
  { id: "spotify", name: "Spotify", accent: "#1db954" },
  { id: "epic", name: "Epic Games", accent: "#a0a0a0" },
].filter((u) => !providers.some((p) => p.id === u.id));

export function getProvider(id: string) {
  return providers.find((p) => p.id === id);
}
