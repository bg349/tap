import { dayKey } from "./streaks";

/** Start of the current day in a timezone (DST-safe), as epoch ms. Same day boundary as TapCap and streaks. */
export function startOfDay(now: number, tz: string): number {
  const [y, m, d] = dayKey(now, tz).split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d);
  const offset = (t: number) => {
    const p = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(new Date(t));
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(t / 1000) * 1000;
  };
  let t = wall - offset(wall);
  t = wall - offset(t);
  // Where clocks jump over midnight (Havana, Santiago, the Azores) 00:00 does not exist, and the sum above
  // lands in the previous day's last hour. Step forward to the first instant that really is today.
  const today = dayKey(now, tz);
  for (let i = 0; i < 12 && dayKey(t, tz) !== today; i++) t += 15 * 60_000;
  return t;
}
