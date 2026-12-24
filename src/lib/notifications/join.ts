/** Wording for "Join in" notifications, shared by the notifications page and web push. */
const NAMES: Record<string, string> = {
  chesscom: "chess.com", lichess: "Lichess", lastfm: "Last.fm", spotify: "Spotify", letterboxd: "Letterboxd",
  steam: "Steam", xbox: "Xbox", roblox: "Roblox", twitch: "Twitch", github: "GitHub", reddit: "Reddit", duolingo: "Duolingo", anilist: "AniList", bluesky: "Bluesky", listenbrainz: "ListenBrainz", mastodon: "Mastodon", hackernews: "Hacker News", codeforces: "Codeforces", youtube: "YouTube", strava: "Strava", hevy: "Hevy", wordle: "Wordle",
};

/** "wants to join your chess game", "wants to listen along", ... */
export function joinInPhrase(source: string | null | undefined): string {
  switch (source) {
    case "chesscom":
    case "lichess": return "wants to join your chess game";
    case "lastfm":
    case "listenbrainz":
    case "spotify": return "wants to listen along";
    case "twitch": return "wants to watch your stream";
    case "steam":
    case "xbox":
    case "roblox": return "wants to join your game";
    default: return `wants to join you on ${NAMES[source ?? ""] ?? "Tap"}`;
  }
}

export const tapBackPhrase = "tapped back. You're on!";
