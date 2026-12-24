/**
 * Streak logic shared by profiles, the feed, leaderboards and recaps.
 * Pure functions only: feed rows in, streak numbers out. Rows are expected to be
 * already filtered by privacy/RLS (paused apps and sharing never reach here).
 */

export interface StreakRow { source: string; occurred_at: string }

export interface Streak {
  key: string;
  /** Provider id for per-app streaks (matches the item source). */
  source?: string;
  label: string;
  current: number;
  longest: number;
  /** Active today (in the viewer's timezone), so the flame is lit. */
  activeToday: boolean;
  /** Last 7 days, oldest first, true when active. */
  week: boolean[];
}

export const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];
/** Long enough to reach the 365-day milestone (a shorter window would cap every streak). */
export const STREAK_WINDOW_DAYS = 400;

export function isValidTz(tz: string | undefined | null): tz is string {
  if (!tz) return false;
  try { new Intl.DateTimeFormat("en-CA", { timeZone: tz }); return true; } catch { return false; }
}

/** YYYY-MM-DD of an instant in a timezone. */
export function dayKey(iso: string | number | Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

function shift(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Consecutive-day math for one set of active days. A streak survives until the end of the next day. */
export function streakFromDays(days: Set<string>, today: string): { current: number; longest: number; activeToday: boolean; week: boolean[] } {
  const activeToday = days.has(today);
  let cur = 0;
  let d = activeToday ? today : shift(today, -1);
  while (days.has(d)) { cur++; d = shift(d, -1); }
  const sorted = [...days].sort();
  let longest = 0, run = 0, prev = "";
  for (const day of sorted) {
    run = prev && shift(prev, 1) === day ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = day;
  }
  const week = Array.from({ length: 7 }, (_, i) => days.has(shift(today, i - 6)));
  return { current: cur, longest, activeToday, week };
}

const LABELS: Record<string, string> = { lastfm: "Last.fm", chesscom: "chess.com", lichess: "Lichess", letterboxd: "Letterboxd", reddit: "Reddit", duolingo: "Duolingo", twitch: "Twitch", steam: "Steam", xbox: "Xbox", spotify: "Spotify", bluesky: "Bluesky", listenbrainz: "ListenBrainz", mastodon: "Mastodon", hackernews: "Hacker News", codeforces: "Codeforces", youtube: "YouTube", hevy: "Hevy", wordle: "Wordle" };
const labelFor = (src: string) => LABELS[src] ?? src;

/** One overall Tap streak plus a streak per connected app that has any activity. */
export function buildStreaks(rows: StreakRow[], tz: string, now = Date.now()): { overall: Streak; apps: Streak[] } {
  const zone = isValidTz(tz) ? tz : "UTC";
  const today = dayKey(now, zone);
  const all = new Set<string>();
  const per = new Map<string, Set<string>>();
  for (const r of rows) {
    const day = dayKey(r.occurred_at, zone);
    all.add(day);
    let s = per.get(r.source);
    if (!s) per.set(r.source, (s = new Set()));
    s.add(day);
  }
  const mk = (key: string, label: string, days: Set<string>): Streak => ({ key, label, ...streakFromDays(days, today) });
  const apps = [...per.entries()]
    .map(([src, days]) => ({ ...mk(src, labelFor(src), days), source: src }))
    .sort((a, b) => b.current - a.current || b.longest - a.longest);
  return { overall: mk("tap", "Tap", all), apps };
}

/** The milestone just reached when the streak sits exactly on one, else null. */
export function milestoneFor(n: number): number | null {
  return MILESTONES.includes(n) ? n : null;
}
