import type { FeedItem } from "@/lib/providers/types";
import { GROUPS } from "@/lib/feed/stories";
import { isNowPlaying } from "@/lib/feed/music";
import { buildRecap } from "@/lib/feed/recap";
import { dayKey, isValidTz } from "@/lib/feed/streaks";
import { COLORS } from "@/lib/tapcap/card";

export const FIRST_MONTH_DAYS = 30;

/** Everything the picture needs. Built only from the owner's own, shareable activity; no friends, no titles of private things. */
export interface FirstMonthData {
  name: string;
  handle: string;
  /** "FIRST MONTH ON TAP", "FIRST 9 DAYS ON TAP" ... says exactly how long it covers. */
  label: string;
  /** Days the card covers (1..30). */
  span: number;
  /** Day the account started, YYYY-MM-DD. */
  start: string;
  taps: number;
  activeDays: number;
  apps: number;
  /** The one memorable line, and a quieter line under it. */
  line: string;
  sub: string;
  /** Per calendar day of the window, oldest first: taps that day. Length = span. */
  days: { day: string; n: number }[];
  /** Busiest day in the window. */
  best: { day: string; n: number } | null;
  /** Apps by taps, largest first (max 5). */
  sources: { label: string; n: number; color: string }[];
  tier: "busy" | "light" | "tiny";
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
const prettyDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Longest run of back-to-back active days. */
export function longestRun(days: Set<string>): number {
  let best = 0, run = 0, prev = "";
  for (const d of [...days].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return best;
}

/** The window of the first month: from the join instant, 30 days at most, never past now. */
export function firstMonthWindow(joinedAt: string, now: number): { from: number; to: number; elapsedDays: number } {
  const from = new Date(joinedAt).getTime();
  const to = Math.min(from + FIRST_MONTH_DAYS * 86_400_000, now);
  return { from, to, elapsedDays: Math.max(0, Math.floor((to - from) / 86_400_000)) };
}

/**
 * Pure. `items` must already be limited to what the owner has chosen to share (not hidden, not paused, not "Only me",
 * verified). Anything outside the window is ignored here too, as a second guard.
 * Returns null when there is nothing to show (zero taps), so callers can hide the card.
 */
export function buildFirstMonth(
  items: FeedItem[],
  me: { name: string; handle: string; joinedAt: string },
  now: number,
  tz = "UTC",
): FirstMonthData | null {
  const zone = isValidTz(tz) ? tz : "UTC";
  const { from, to, elapsedDays } = firstMonthWindow(me.joinedAt, now);
  const inWin = items.filter((i) => { const t = new Date(i.occurredAt).getTime(); return t >= from && t <= to; });
  let counted = inWin.filter((i) => !isNowPlaying(i.source, i.kind));
  if (!counted.length) return null;

  const start = dayKey(from, zone);
  const lastDay = dayKey(to, zone);
  const span = Math.min(FIRST_MONTH_DAYS, Math.max(1, Math.round((new Date(`${lastDay}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) / 86_400_000) + 1));
  const perDay = new Map<string, number>();
  for (const i of counted) { const k = dayKey(i.occurredAt, zone); perDay.set(k, (perDay.get(k) ?? 0) + 1); }
  const days = Array.from({ length: span }, (_, k) => { const day = addDays(start, k); return { day, n: perDay.get(day) ?? 0 }; });
  // The 30 x 24 h window can touch a 31st calendar day in the viewer's zone. The squares only show `span` days,
  // so taps on that extra day are left out of every number, and the totals always match the picture.
  const shown = new Set(days.map((d) => d.day));
  counted = counted.filter((i) => shown.has(dayKey(i.occurredAt, zone)));
  if (!counted.length) return null;
  const active = new Set(days.filter((d) => d.n > 0).map((d) => d.day));
  const best = days.reduce<{ day: string; n: number } | null>((a, d) => (d.n > (a?.n ?? 0) ? d : a), null);

  const groups = new Map<string, { label: string; n: number; color: string }>();
  for (const i of counted) {
    const g = GROUPS[i.source] ?? { key: i.source, label: i.source.charAt(0).toUpperCase() + i.source.slice(1) };
    const cur = groups.get(g.key);
    if (cur) cur.n++; else groups.set(g.key, { label: g.label, n: 1, color: COLORS[g.key] ?? "#ff6a1a" });
  }
  const sources = [...groups.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));

  const r = buildRecap(counted, zone);
  const run = longestRun(active);
  const taps = counted.length;
  const top = r.topArtists[0];
  let line: string, sub: string;
  if (run >= 3) {
    line = `You showed up ${run} days in a row.`;
    sub = `${plural(taps, "tap")} across ${plural(sources.length, "app")}.`;
  } else if (top && top.count >= 3) {
    line = `You played ${top.name} ${top.count} times.`;
    sub = `${plural(r.songs, "song")} so far.`;
  } else if (r.chess && r.chess.games >= 3 && r.chess.wins >= 1) {
    line = `${plural(r.chess.games, "chess game")}, ${r.chess.wins} won.`;
    sub = `${plural(taps, "tap")} in all.`;
  } else if (r.films.count >= 2) {
    line = `You logged ${r.films.count} films.`;
    sub = `${plural(taps, "tap")} in all.`;
  } else if (active.size >= 2) {
    line = `You tapped in on ${active.size} different days.`;
    sub = `${plural(taps, "tap")} across ${plural(sources.length, "app")}.`;
  } else {
    line = "Every streak starts with one tap.";
    sub = `Your first one landed on ${prettyDay([...active][0])}.`;
  }

  const label = elapsedDays >= FIRST_MONTH_DAYS ? "FIRST MONTH ON TAP" : span <= 1 ? "FIRST DAY ON TAP" : `FIRST ${span} DAYS ON TAP`;
  const tier = taps >= 40 && active.size >= 7 ? "busy" : taps >= 8 && active.size >= 3 ? "light" : "tiny";
  return {
    name: me.name, handle: me.handle, label, span, start, taps, activeDays: active.size, apps: sources.length,
    line, sub, days, best: best && best.n > 0 ? best : null, sources: sources.slice(0, 5), tier,
  };
}
