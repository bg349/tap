/**
 * Streak logic shared by profiles, the feed, leaderboards and recaps.
 * Pure functions only: feed rows in, streak numbers out. Rows are expected to be
 * already filtered by privacy/RLS (paused apps and sharing never reach here).
 */

export interface StreakRow { source: string; occurred_at: string }

export interface Streak {
  key: string;
  label: string;
  current: number;
  longest: number;
  /** Active today (in the viewer's timezone), so the flame is lit. */
  activeToday: boolean;
  /** Last 7 days, oldest first, true when active. */
  week: boolean[];
}

/** Sources that count as one "app" for streak purposes. */
export const STREAK_GROUPS: { key: string; label: string; sources: string[] }[] = [
  { key: "music", label: "Music", sources: ["lastfm", "spotify"] },
  { key: "chess", label: "Chess", sources: ["chesscom", "lichess"] },
  { key: "film", label: "Films", sources: ["letterboxd"] },
  { key: "duolingo", label: "Duolingo", sources: ["duolingo"] },
  { key: "reddit", label: "Reddit", sources: ["reddit"] },
  { key: "twitch", label: "Twitch", sources: ["twitch"] },
  { key: "games", label: "Gaming", sources: ["steam", "xbox"] },
];

export const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];
export const STREAK_WINDOW_DAYS = 120;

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

/** One overall Tap streak plus a streak per app group that has any activity. */
export function buildStreaks(rows: StreakRow[], tz: string, now = Date.now()): { overall: Streak; apps: Streak[] } {
  const zone = isValidTz(tz) ? tz : "UTC";
  const today = dayKey(now, zone);
  const all = new Set<string>();
  const per = new Map<string, Set<string>>();
  for (const r of rows) {
    const day = dayKey(r.occurred_at, zone);
    all.add(day);
    const g = STREAK_GROUPS.find((x) => x.sources.includes(r.source));
    if (!g) continue;
    let s = per.get(g.key);
    if (!s) per.set(g.key, (s = new Set()));
    s.add(day);
  }
  const mk = (key: string, label: string, days: Set<string>): Streak => ({ key, label, ...streakFromDays(days, today) });
  const apps = STREAK_GROUPS.filter((g) => per.has(g.key))
    .map((g) => mk(g.key, g.label, per.get(g.key)!))
    .sort((a, b) => b.current - a.current || b.longest - a.longest);
  return { overall: mk("tap", "Tap", all), apps };
}

/** The milestone just reached when the streak sits exactly on one, else null. */
export function milestoneFor(n: number): number | null {
  return MILESTONES.includes(n) ? n : null;
}
