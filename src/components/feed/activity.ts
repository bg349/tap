/** Generic, source-keyed wording so new services drop in; unknown sources fall back to their title. */
const VERBS: Record<string, Record<string, string>> = {
  chesscom: { game: "finished a game", milestone: "hit a new rating high" },
  lastfm: { listening: "is listening to", track: "played" },
  letterboxd: { watched: "watched a film", review: "reviewed a film" },
  spotify: { listening: "is listening to", track: "played" },
  wordle: { result: "played Wordle" },
  hevy: { workout: "finished a workout" },
  strava: { run: "completed a run", ride: "completed a ride", activity: "finished a workout" },
  lichess: { game: "finished a game", playing: "is playing a game" },
  reddit: { post: "posted on Reddit", comment: "commented on Reddit" },
  twitch: { live: "is live on Twitch", broadcast: "streamed on Twitch", clip: "made a clip" },
  github: { push: "pushed code", pr: "worked on a pull request", issue: "worked on an issue", star: "starred a repo", create: "created a repo", fork: "forked a repo", release: "shipped a release", comment: "commented on GitHub", review: "reviewed code" },
  roblox: { badge: "earned a Roblox badge", playing: "is playing", played: "played" },
  duolingo: { practice: "practiced a language" },
  listenbrainz: { listening: "is listening to", track: "played" },
  mastodon: { post: "posted on Mastodon" },
  bluesky: { post: "posted on Bluesky" },
  hackernews: { story: "shared on Hacker News", comment: "commented on Hacker News" },
  youtube: { video: "uploaded a video" },
  codeforces: { solve: "solved a problem" },
  anilist: { anime: "updated their anime list", manga: "updated their manga list" },
  xbox: { playing: "is playing", played: "played" },
  steam: { playing: "is playing", played: "played", achievement: "unlocked an achievement" },
};

export function verbFor(source: string, kind: string, live = true) {
  return VERBS[source]?.[live ? kind : pastKind(kind)] ?? VERBS[source]?.[kind] ?? "did something";
}

/** What a live-kind row turns into once it is stale. */
export function pastKind(kind: string) {
  return kind === "listening" ? "track" : kind === "playing" ? "played" : kind === "live" ? "broadcast" : kind;
}

/** Recent-activity window (feed card highlight, friends panel "recent"). Not the same as live. */
export const LIVE_MS = 15 * 60_000;

/**
 * Rows that mean "happening right now" and how long after their last refresh they still do.
 * Roblox refreshes every sync (~1 min) so 3 min covers a missed check; Last.fm rows are
 * re-stamped every 5 min while a track plays, so 7 min; anything older is past, never live.
 */
const LIVE_KINDS: Record<string, Record<string, number>> = {
  roblox: { playing: 3 * 60_000 },
  lastfm: { listening: 7 * 60_000 },
  spotify: { listening: 7 * 60_000 },
  listenbrainz: { listening: 7 * 60_000 },
  steam: { playing: 5 * 60_000 },
  xbox: { playing: 5 * 60_000 },
  lichess: { playing: 5 * 60_000 },
  twitch: { live: 10 * 60_000 },
};

/** A post whose live-kind row has gone stale becomes its past-tense self ("playing" -> "played"). */
export function settle<T extends { source: string; kind: string; occurredAt: string; detail: string | null; now?: number }>(p: T, now: number): T {
  const live = LIVE_KINDS[p.source]?.[p.kind];
  if (!live || isLive(p.source, p.kind, p.occurredAt, now)) return { ...p, now };
  return { ...p, now, kind: pastKind(p.kind), detail: p.detail && /playing now/i.test(p.detail) ? "Recent session" : p.detail };
}

/** The one rule for "Live now" / "Playing now" / equalizers: a live-kind row that is still fresh. */
export function isLive(source: string, kind: string, occurredAt: string, now: number = Date.now()) {
  const win = LIVE_KINDS[source]?.[kind];
  if (!win) return false;
  const age = now - new Date(occurredAt).getTime();
  return age >= -60_000 && age <= win;
}
