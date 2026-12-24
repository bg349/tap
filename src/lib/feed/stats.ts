import type { FeedItem } from "@/lib/providers/types";
import { buildRecap, cap, type Ranked } from "./recap";
import { dayKey as tzDay, isValidTz } from "./streaks";
import { startOfDay } from "./day";
import { isMusic } from "./music";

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

const zoneOf = (tz: string) => (isValidTz(tz) ? tz : "UTC");

/** Consecutive-day run ending today or yesterday, in the viewer's time zone (same day boundary as streaks and TapCap). */
export function dayStreak(days: Iterable<string>, now = Date.now(), tz = "UTC"): number {
  const set = new Set(days);
  const zone = zoneOf(tz);
  let t = now;
  if (!set.has(tzDay(t, zone))) t -= 86_400_000;
  let n = 0;
  while (set.has(tzDay(t, zone))) { n++; t -= 86_400_000; }
  return n;
}

/** One bucket per local day, oldest first. Walks calendar days from today's local midnight so DST never skips or doubles a day. */
export function dailySeries(items: FeedItem[], now = Date.now(), days = STATS_DAYS, tz = "UTC"): DayBucket[] {
  const zone = zoneOf(tz);
  const counts = new Map<string, number>();
  for (const it of items) counts.set(tzDay(it.occurredAt, zone), (counts.get(tzDay(it.occurredAt, zone)) ?? 0) + 1);
  const midnight = startOfDay(now, zone);
  return Array.from({ length: days }, (_, i) => {
    // Noon of the target day sits far from any DST jump, so it names the right calendar day.
    const day = tzDay(midnight - (days - 1 - i) * 86_400_000 + 12 * 3_600_000, zone);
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

export function buildSourceStats(items: FeedItem[], now = Date.now(), tz = "UTC"): SourceStats[] {
  const zone = zoneOf(tz);
  const by = new Map<string, FeedItem[]>();
  for (const it of items) by.set(it.source, [...(by.get(it.source) ?? []), it]);
  const out: SourceStats[] = [];
  for (const [source, list] of by) {
    const days = new Set(list.map((i) => tzDay(i.occurredAt, zone)));
    const s: SourceStats = {
      source, total: list.length, lastDay: [...days].sort().at(-1) ?? null,
      streak: dayStreak(days, now, zone), facts: [],
    };
    const asc = [...list].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    if (isMusic(source)) {
      const r = buildRecap(list, zone);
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
      for (const m of buildRecap(list, zone).chess?.modes ?? []) {
        if (m.bestRating) s.facts.push({ label: `${cap(m.mode)} peak`, value: String(m.bestRating) });
      }
      if (trend.length > 1) { const d = trend.at(-1)! - trend[0]; s.facts.push({ label: "Rating change", value: `${d > 0 ? "+" : ""}${d}` }); }
    } else if (source === "letterboxd") {
      const r = buildRecap(list, zone);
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
