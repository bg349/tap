/** Generic, source-keyed wording so new services drop in; unknown sources fall back to their title. */
const VERBS: Record<string, Record<string, string>> = {
  chesscom: { game: "finished a game", milestone: "hit a new rating high" },
  lastfm: { listening: "is listening to", track: "played" },
  letterboxd: { watched: "watched a film", review: "reviewed a film" },
  spotify: { listening: "is listening to", track: "played" },
  strava: { run: "completed a run", ride: "completed a ride", activity: "finished a workout" },
  lichess: { game: "finished a game", playing: "is playing a game" },
  reddit: { post: "posted on Reddit", comment: "commented on Reddit" },
  twitch: { live: "is live on Twitch", broadcast: "streamed on Twitch", clip: "made a clip" },
  github: { push: "pushed code", pr: "worked on a pull request", issue: "worked on an issue", star: "starred a repo", create: "created a repo", fork: "forked a repo", release: "shipped a release", comment: "commented on GitHub", review: "reviewed code" },
  roblox: { badge: "earned a Roblox badge", playing: "is playing", played: "played" },
  duolingo: { practice: "practiced a language" },
  xbox: { playing: "is playing", played: "played" },
  steam: { playing: "is playing", played: "played", achievement: "unlocked an achievement" },
};
const ICONS: Record<string, string> = { chesscom: "♟", lichess: "♞", reddit: "💬", twitch: "📺", github: "⌨", roblox: "🧱", duolingo: "🦉", lastfm: "♪", spotify: "♪", strava: "↗", steam: "🎮", xbox: "🎮", letterboxd: "🎬" };

export function verbFor(source: string, kind: string) {
  return VERBS[source]?.[kind] ?? "did something";
}
export const iconFor = (source: string) => ICONS[source] ?? "•";

/** Posts newer than this count as "live". */
export const LIVE_MS = 15 * 60_000;
