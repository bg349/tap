import { dayKey } from "@/lib/feed/streaks";

/** Today's TapCap opens at this local hour (24h clock) in the viewer's own time zone. */
export const DROP_HOUR = 20;

/** Epoch ms of `hour`:00 wall-clock on `day` (YYYY-MM-DD) in `tz`. DST-safe. */
export function wallTime(day: string, hour: number, tz: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d, hour);
  const offset = (t: number) => {
    const p = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(new Date(t));
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(t / 1000) * 1000;
  };
  let t = wall - offset(wall);
  t = wall - offset(t);
  return t;
}

/** The moment `day`'s TapCap opens (8 PM that day in `tz`). */
export function unlockAt(day: string, tz: string): number {
  return wallTime(day, DROP_HOUR, tz);
}

/**
 * Is the TapCap for `day` open to view? Past days always are; today's opens at 8 PM local time.
 * A future day (clock oddities) stays closed.
 */
export function isTapcapOpen(day: string, now: number, tz: string): boolean {
  const today = dayKey(now, tz);
  if (day < today) return true;
  if (day > today) return false;
  return now >= unlockAt(day, tz);
}

/** "3h 12m", "12m", "under a minute" for a countdown. */
export function formatCountdown(ms: number): string {
  const m = Math.ceil(Math.max(0, ms) / 60_000);
  if (m <= 0) return "under a minute";
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}
