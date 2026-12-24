import type { FeedItem } from "@/lib/providers/types";
import { GAME_SOURCES, GROUPS } from "@/lib/feed/stories";
import { isNowPlaying } from "@/lib/feed/music";
import { dayKey } from "@/lib/feed/streaks";

/**
 * The shape of a day: when the taps happened, hour by hour, and how that sits against the person's own usual
 * day of the week. Pure, own synced items only. A comparison needs real history (3+ earlier active
 * same-weekday days); without it there is no "usual", never a made-up one. Only the up side is ever put in words.
 */
export interface DayShape {
  /** Taps per local hour, 24 entries. */
  hours: number[];
  /** App (group key) with the most taps in each hour, "" for an empty hour. */
  lead: string[];
  total: number;
  first: string | null;
  last: string | null;
  /** Local hour (0-23) with the most taps, null when the day is flat. */
  peak: number | null;
  /** Taps per app for the day, biggest first. */
  apps: { key: string; label: string; n: number }[];
}
export interface Usual {
  hours: number[];
  total: number;
  apps: Record<string, number>;
  /** How many earlier days it is built from. */
  days: number;
  weekday: string;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function hourParts(iso: string, tz: string): { h: number; m: number } {
  let f = fmtCache.get(tz);
  if (!f) { f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "numeric", hourCycle: "h23" }); fmtCache.set(tz, f); }
  const p = f.formatToParts(new Date(iso));
  return { h: Number(p.find((x) => x.type === "hour")?.value ?? 0) % 24, m: Number(p.find((x) => x.type === "minute")?.value ?? 0) };
}
export const clock = (h: number, m: number) => `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
export const hourWord = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

/** Same counting as the card: now-playing rows never count, a game counts once per day. */
export function shapeOfDay(items: FeedItem[], tz: string): DayShape {
  const hours = new Array<number>(24).fill(0);
  const per = Array.from({ length: 24 }, () => new Map<string, number>());
  const apps = new Map<string, { key: string; label: string; n: number }>();
  const games = new Set<string>();
  let first: { t: number; s: string } | null = null, last: { t: number; s: string } | null = null;
  const sorted = [...items].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  for (const i of sorted) {
    if (isNowPlaying(i.source, i.kind)) continue;
    if (GAME_SOURCES.includes(i.source)) {
      if (i.kind !== "played" && i.kind !== "playing") continue;
      const t = `${i.source}:${i.title.toLowerCase()}`;
      if (games.has(t)) continue;
      games.add(t);
    }
    const g = GROUPS[i.source] ?? { key: i.source, label: i.source.charAt(0).toUpperCase() + i.source.slice(1) };
    const { h, m } = hourParts(i.occurredAt, tz);
    hours[h]++;
    per[h].set(g.key, (per[h].get(g.key) ?? 0) + 1);
    const a = apps.get(g.key);
    if (a) a.n++; else apps.set(g.key, { key: g.key, label: g.label, n: 1 });
    const t = h * 60 + m, s = clock(h, m);
    if (!first || t < first.t) first = { t, s };
    if (!last || t > last.t) last = { t, s };
  }
  const total = hours.reduce((n, v) => n + v, 0);
  const max = Math.max(...hours);
  const lead = per.map((m) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "");
  // A peak only means something when one hour clearly stands out.
  const peak = max >= 2 && hours.filter((v) => v === max).length === 1 ? hours.indexOf(max) : null;
  return { hours, lead, total, first: first?.s ?? null, last: last?.s ?? null, peak, apps: [...apps.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)) };
}

const median = (v: number[]) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
export const WEEKDAY = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });

/** The median of the same weekday over the last 8 weeks, counting only days that had activity. Null with fewer than 3. */
export function usualFor(day: string, shapes: Map<string, DayShape>): Usual | null {
  const prior: DayShape[] = [];
  for (let w = 1; w <= 8; w++) { const s = shapes.get(addDays(day, -7 * w)); if (s && s.total > 0) prior.push(s); }
  if (prior.length < 3) return null;
  const keys = new Set(prior.flatMap((s) => s.apps.map((a) => a.key)));
  const apps: Record<string, number> = {};
  for (const k of keys) apps[k] = median(prior.map((s) => s.apps.find((a) => a.key === k)?.n ?? 0));
  return {
    hours: Array.from({ length: 24 }, (_, h) => median(prior.map((s) => s.hours[h]))),
    total: median(prior.map((s) => s.total)), apps, days: prior.length, weekday: WEEKDAY(day),
  };
}

/** Plain, only-good-news percentage: null unless the day is clearly above usual. */
export function upBy(total: number, usual: number): number | null {
  if (usual < 3 || total <= usual) return null;
  const p = Math.round(((total - usual) / usual) * 100);
  return p >= 10 ? p : null;
}

export function shapesByDay(byDay: Map<string, FeedItem[]>, tz: string): Map<string, DayShape> {
  const out = new Map<string, DayShape>();
  for (const [k, list] of byDay) out.set(k, shapeOfDay(list, tz));
  return out;
}
export { dayKey };
