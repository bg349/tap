import type { FeedItem } from "@/lib/providers/types";
import { buildRecap, cap, type Ranked } from "./recap";

export const STATS_DAYS = 30;

export interface DayBucket { day: string; count: number }
export interface SourceStats {
  source: string;
  total: number;
  /** Label for total when it isn't plain items (e.g. unique Roblox games). */
  unit?: string;
  lastDay: string | null;
  /** Consecutive days (ending today or yesterday) with at least one item from this source. */
  streak: number;
  topA?: Ranked[];
  topB?: Ranked[];
  record?: { wins: number; losses: number; draws: number };
  ratingTrend?: number[];
  facts: { label: string; value: string }[];
}

const dayKey = (iso: string) => iso.slice(0, 10);

/** Reusable by streaks/leaderboards: consecutive-day run ending today or yesterday (UTC days). */
export function dayStreak(days: Iterable<string>, now = Date.now()): number {
  const set = new Set(days);
  let t = now;
  if (!set.has(dayKey(new Date(t).toISOString()))) t -= 86_400_000;
  let n = 0;
  while (set.has(dayKey(new Date(t).toISOString()))) { n++; t -= 86_400_000; }
  return n;
}

export function dailySeries(items: FeedItem[], now = Date.now(), days = STATS_DAYS): DayBucket[] {
  const counts = new Map<string, number>();
  for (const it of items) counts.set(dayKey(it.occurredAt), (counts.get(dayKey(it.occurredAt)) ?? 0) + 1);
  return Array.from({ length: days }, (_, i) => {
    const day = dayKey(new Date(now - (days - 1 - i) * 86_400_000).toISOString());
    return { day, count: counts.get(day) ?? 0 };
  });
}

function top(map: Map<string, Ranked>, n = 5) {
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, n);
}
function bump(map: Map<string, Ranked>, key: string, name: string, sub?: string) {
  const c = map.get(key);
  if (c) c.count++; else map.set(key, { name, sub, count: 1 });
}

export function buildSourceStats(items: FeedItem[], now = Date.now()): SourceStats[] {
  const by = new Map<string, FeedItem[]>();
  for (const it of items) by.set(it.source, [...(by.get(it.source) ?? []), it]);
  const out: SourceStats[] = [];
  for (const [source, list] of by) {
    const days = new Set(list.map((i) => dayKey(i.occurredAt)));
    const s: SourceStats = {
      source, total: list.length, lastDay: [...days].sort().at(-1) ?? null,
      streak: dayStreak(days, now), facts: [],
    };
    const asc = [...list].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    if (source === "lastfm") {
      const r = buildRecap(list);
      s.topA = r.topArtists.length ? top(new Map(r.topArtists.map((a) => [a.name, a]))) : [];
      s.topB = r.topTracks;
      s.total = r.songs;
      s.facts.push({ label: "Songs", value: String(r.songs) });
      s.facts.push({ label: "Distinct artists", value: String(new Set(list.map((i) => String(i.payload.artist ?? i.detail ?? "").toLowerCase()).filter(Boolean)).size) });
    } else if (source === "chesscom" || source === "lichess") {
      const g = asc.filter((i) => i.kind === "game");
      const rec = { wins: 0, losses: 0, draws: 0 };
      const modes = new Map<string, Ranked>();
      const trend: number[] = [];
      for (const i of g) {
        const o = i.payload.outcome;
        if (o === "win") rec.wins++; else if (o === "loss") rec.losses++; else rec.draws++;
        if (typeof i.payload.timeClass === "string") bump(modes, i.payload.timeClass, cap(i.payload.timeClass));
        if (typeof i.payload.rating === "number") trend.push(i.payload.rating);
      }
      s.record = rec; s.ratingTrend = trend.slice(-30); s.topA = top(modes, 4);
      const n = rec.wins + rec.losses + rec.draws;
      if (n) s.facts.push({ label: "Win rate", value: `${Math.round((rec.wins / n) * 100)}%` });
      for (const m of buildRecap(list).chess?.modes ?? []) {
        if (m.bestRating) s.facts.push({ label: `${cap(m.mode)} peak`, value: String(m.bestRating) });
      }
      if (trend.length > 1) { const d = trend.at(-1)! - trend[0]; s.facts.push({ label: "Rating change", value: `${d > 0 ? "+" : ""}${d}` }); }
    } else if (source === "letterboxd") {
      const r = buildRecap(list);
      s.facts.push({ label: "Films", value: String(r.films.count) });
      if (r.films.avgRating) s.facts.push({ label: "Avg rating", value: `${r.films.avgRating}★` });
      s.topA = list.slice(0, 5).map((i) => ({ name: i.title, count: 1 }));
    } else if (source === "reddit") {
      const subs = new Map<string, Ranked>();
      let posts = 0, comments = 0;
      for (const i of list) {
        if (i.kind === "post") posts++; else comments++;
        const sr = i.payload.subreddit;
        if (typeof sr === "string") bump(subs, sr, `r/${sr}`);
      }
      s.topA = top(subs);
      s.facts.push({ label: "Posts", value: String(posts) }, { label: "Comments", value: String(comments) });
    } else if (source === "github") {
      const repos = new Map<string, Ranked>();
      let commits = 0, prs = 0;
      for (const i of list) {
        if (i.kind === "push") commits += typeof i.payload.count === "number" ? i.payload.count : 1;
        if (i.kind === "pr") prs++;
        const r = i.payload.repo;
        if (typeof r === "string") bump(repos, r, r);
      }
      s.topA = top(repos);
      s.facts.push({ label: "Commits", value: String(commits) }, { label: "Pull requests", value: String(prs) });
    } else if (source === "roblox") {
      const gl = list.filter((i) => i.kind === "played" || i.kind === "playing");
      const gm = new Map<string, Ranked>();
      for (const i of gl) bump(gm, i.title.toLowerCase(), i.title);
      s.topA = top(gm);
      s.total = gm.size;
      s.unit = "games";
      s.facts.push({ label: "Games", value: String(gm.size) }, { label: "Badges", value: String(list.length - gl.length) });
    } else if (source === "twitch") {
      const streams = list.filter((i) => i.kind === "broadcast");
      const secs = streams.reduce((a, i) => a + (typeof i.payload.seconds === "number" ? i.payload.seconds : 0), 0);
      s.facts.push({ label: "Streams", value: String(streams.length) }, { label: "Clips", value: String(list.filter((i) => i.kind === "clip").length) });
      if (secs) s.facts.push({ label: "Hours streamed", value: String(Math.round(secs / 360) / 10) });
    } else if (source === "duolingo") {
      const st = list.map((i) => i.payload.streak).filter((x): x is number => typeof x === "number");
      if (st.length) s.facts.push({ label: "Streak", value: `${Math.max(...st)} days` });
      const xp = list.map((i) => i.payload.totalXp).filter((x): x is number => typeof x === "number");
      if (xp.length) s.facts.push({ label: "Total XP", value: Math.max(...xp).toLocaleString() });
    }
    out.push(s);
  }
  return out.sort((a, b) => b.total - a.total);
}
