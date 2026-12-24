import { playMinutes } from "./duration";
import type { FeedPost } from "./queries";
import { MUSIC_SOURCES as MUSIC_LIST } from "./music";

/** Same person + same service within this gap (between neighbouring items) belong together. */
export const GROUP_GAP_MS = 3 * 3600_000;
/** Only collapse when there are at least this many items; fewer render as normal cards. */
export const GROUP_MIN = 3;

export type FeedEntry =
  | { type: "post"; post: FeedPost }
  | { type: "group"; key: string; posts: FeedPost[] }; // posts newest-first

const MUSIC_SOURCES = new Set(MUSIC_LIST);
const SAME_PLAY_MS = 20 * 60_000;
const normKey = (p: FeedPost) => {
  const pl = (p.payload ?? {}) as Record<string, unknown>;
  const t = String(pl.track ?? p.title ?? "").trim().toLowerCase();
  const a = String(pl.artist ?? p.detail ?? "").split(" · ")[0].trim().toLowerCase();
  return `${a}|${t}`;
};

/**
 * Pure: one row per real play. A "now playing" row (kind listening) and the scrobble it later becomes
 * are the same play, repeated now-playing syncs are one play, and a scrobble repeated within seconds is a double count.
 * Input and output are newest-first.
 */
export function dedupeMusic(posts: FeedPost[]): FeedPost[] {
  const at = (p: FeedPost) => new Date(p.occurredAt).getTime();
  const plays = new Map<string, FeedPost[]>(); // scrobbles by author+track
  const keyOf = (p: FeedPost) => `${p.author.id}:${p.source}:${normKey(p)}`;
  for (const p of posts) {
    if (MUSIC_SOURCES.has(p.source) && p.kind !== "listening") {
      const k = keyOf(p);
      plays.set(k, [...(plays.get(k) ?? []), p]);
    }
  }
  const keptListening = new Map<string, number>();
  const keptTracks = new Map<string, number>();
  return posts.filter((p) => {
    if (!MUSIC_SOURCES.has(p.source)) return true;
    const k = keyOf(p);
    if (p.kind === "listening") {
      if ((plays.get(k) ?? []).some((s) => Math.abs(at(s) - at(p)) <= SAME_PLAY_MS)) return false;
      const prev = keptListening.get(k);
      if (prev !== undefined && Math.abs(prev - at(p)) <= SAME_PLAY_MS) return false;
      keptListening.set(k, at(p));
      return true;
    }
    const prev = keptTracks.get(k);
    if (prev !== undefined && Math.abs(prev - at(p)) <= 90_000) return false;
    keptTracks.set(k, at(p));
    return true;
  });
}

/** Pure: collapses runs of the same author + source into groups, keeping newest-first order. */
export function groupPosts(posts: FeedPost[]): FeedEntry[] {
  const open = new Map<string, FeedPost[]>();
  const clusters: FeedPost[][] = [];
  for (const p of posts) {
    const k = `${p.author.id}:${p.source}`;
    const cur = open.get(k);
    const last = cur?.[cur.length - 1];
    if (cur && last && new Date(last.occurredAt).getTime() - new Date(p.occurredAt).getTime() <= GROUP_GAP_MS) {
      cur.push(p);
    } else {
      const fresh = [p];
      open.set(k, fresh);
      clusters.push(fresh);
    }
  }
  // clusters are already ordered by their newest member (first-seen order).
  return clusters.flatMap<FeedEntry>((c) =>
    c.length >= GROUP_MIN
      ? [{ type: "group", key: `${c[0].author.id}:${c[0].source}:${c[c.length - 1].id}`, posts: c }]
      : c.map((post) => ({ type: "post", post })),
  );
}

const num = (v: unknown) => (typeof v === "number" ? v : undefined);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Strip (feat. …) / [From …] / "- Remastered" suffixes and truncate long titles. */
export const tidy = (t: string, max = 28) => {
  const s = t.replace(/\s*[([][^)\]]*[)\]]/g, "").replace(/\s+-\s+.*$/, "").replace(/\s+(feat|ft)\.?\s.*$/i, "").trim() || t.trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};
const names = (titles: string[], max = 3) => {
  const t = titles.map((x) => tidy(x));
  return t.length <= max ? t.join(", ") : `${t.slice(0, max).join(", ")} +${t.length - max} more`;
};
const unique = (xs: string[]) => [...new Set(xs)];

export interface GroupSummary {
  /** e.g. "played 8 games" (follows the author's name) */
  headline: string;
  /** e.g. "5 wins, 3 losses · rating 887 → 912" */
  detail: string;
}

/** Per-service wording for a collapsed group. `posts` are newest-first. */
export function summarize(posts: FeedPost[]): GroupSummary {
  const n = posts.length;
  const oldestFirst = [...posts].reverse();
  switch (posts[0].source) {
    case "lichess":
    case "chesscom": {
      const games = oldestFirst.filter((p) => p.kind === "game");
      const w = games.filter((p) => p.payload.outcome === "win").length;
      const l = games.filter((p) => p.payload.outcome === "loss").length;
      const d = games.length - w - l;
      const parts = [plural(w, "win"), plural(l, "loss", "losses")];
      if (d) parts.push(plural(d, "draw"));
      // Rating change in the most-played time control.
      const counts = new Map<string, number>();
      for (const g of games) counts.set(String(g.payload.timeClass), (counts.get(String(g.payload.timeClass)) ?? 0) + 1);
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const rs = games.filter((g) => String(g.payload.timeClass) === top).map((g) => num(g.payload.rating)).filter((r): r is number => r !== undefined);
      let detail = parts.join(", ");
      if (counts.size > 1) detail += ` · ${[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(", ")}`;
      if (rs.length > 1) detail += ` · ${top} rating ${rs[0]} → ${rs[rs.length - 1]}`;
      let run = 0;
      for (const g of [...games].reverse()) { if (g.payload.outcome !== "win") break; run++; }
      if (run >= 2) detail += ` · 🔥 ${run}-win streak`;
      const ms = posts.filter((p) => p.kind === "milestone");
      if (ms.length) detail += ` · ${ms[0].title}`;
      return { headline: `played ${plural(games.length || n, "game")}`, detail };
    }
    case "twitch": {
      const live = posts.some((p) => p.kind === "live");
      const vods = posts.filter((p) => p.kind === "broadcast").length;
      const clips = posts.filter((p) => p.kind === "clip").length;
      const parts = [live ? "live now" : "", vods ? plural(vods, "stream") : "", clips ? plural(clips, "clip") : ""].filter(Boolean);
      return { headline: live ? "is live on Twitch" : "was on Twitch", detail: parts.join(", ") };
    }
    case "github": {
      const pushes = posts.filter((p) => p.kind === "push").reduce((a, p) => a + (num(p.payload.count) ?? 1), 0);
      const prs = posts.filter((p) => p.kind === "pr").length;
      const repos = unique(posts.map((p) => String(p.payload.repo ?? "")).filter(Boolean));
      const parts = [pushes ? plural(pushes, "commit") : "", prs ? plural(prs, "pull request") : ""].filter(Boolean);
      return { headline: "was coding on GitHub", detail: (parts.join(", ") || plural(n, "action")) + (repos.length ? ` · ${names(repos, 2)}` : "") };
    }
    case "roblox": {
      const games = unique(posts.filter((p) => p.kind === "played" || p.kind === "playing").map((p) => p.title));
      if (games.length) {
        const mins = posts.reduce((a, p) => a + playMinutes(p.payload, p.occurredAt), 0);
        return { headline: `played ${plural(games.length, "Roblox game")}`, detail: names(games, 2) + (mins ? ` · ~${mins}m` : "") };
      }
      const t = unique(posts.map((p) => p.title.replace(/^Earned “|”$/g, "")));
      return { headline: `earned ${plural(n, "Roblox badge")}`, detail: names(t, 2) };
    }
    case "reddit": {
      const np = posts.filter((p) => p.kind === "post").length;
      const nc = n - np;
      const subs = unique(posts.map((p) => (p.detail ?? "").split(" · ")[0]).filter(Boolean));
      const parts = [np ? plural(np, "post") : "", nc ? plural(nc, "comment") : ""].filter(Boolean);
      return { headline: "was active on Reddit", detail: parts.join(", ") + (subs.length ? ` · ${names(subs)}` : "") };
    }
    case "letterboxd": {
      const t = unique(posts.map((p) => p.title.replace(/^(Rewatched|Watched) /, "")));
      return { headline: `watched ${plural(t.length, "film")}`, detail: names(t) };
    }
    case "lastfm":
    case "listenbrainz":
    case "spotify": {
      const t = unique(posts.map((p) => p.title));
      const artists = unique(posts.map((p) => (p.detail ?? "").split(" · ")[0].trim()).filter(Boolean));
      const who = artists.length ? ` · ${names(artists, 2)}` : "";
      return { headline: `listened to ${plural(n, "track")}`, detail: names(t, 2) + who };
    }
    case "xbox":
    case "steam": {
      const t = unique(posts.map((p) => p.title));
      const hrs = posts.map((p) => /([\d.]+)\s*h/.exec(p.detail ?? "")?.[1]).filter(Boolean).map(Number);
      const total = hrs.reduce((a, b) => a + b, 0);
      return { headline: `played ${plural(t.length, "game")}`, detail: names(t) + (total ? ` · ${Math.round(total)}h` : "") };
    }
    case "strava":
      return { headline: `logged ${plural(n, "activity", "activities")}`, detail: names(unique(posts.map((p) => p.title))) };
    default:
      return { headline: `did ${n} things`, detail: names(unique(posts.map((p) => p.title))) };
  }
}
