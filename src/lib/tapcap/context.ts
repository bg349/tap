/**
 * One true line that puts a day in the context of the person's own recent days ("Your busiest day in 2 weeks").
 * Only good news or plain facts: there is never wording about days missed, streaks lost or falling behind.
 * Pure: takes per-day totals already built from synced items.
 */
export interface DayTotals { taps: number; groups: { label: string; n: number }[] }
export interface DayNote { text: string; headline?: string }

const WINDOW = 28;
function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
const spanWords = (days: number) => (days >= 28 ? "4 weeks" : days >= 21 ? "3 weeks" : days >= 14 ? "2 weeks" : "this week");

export function dayNote(totals: Map<string, DayTotals>, day: string): DayNote | null {
  const cur = totals.get(day);
  if (!cur || cur.taps < 1) return null;
  const prior: [string, DayTotals][] = [];
  for (let i = 1; i <= WINDOW; i++) { const k = addDays(day, -i), t = totals.get(k); if (t && t.taps > 0) prior.push([k, t]); }
  // How far back the history really goes (never claim "4 weeks" from 5 days of data).
  const oldest = prior.length ? prior[prior.length - 1][0] : day;
  const span = Math.round((Date.parse(day) - Date.parse(oldest)) / 86_400_000) + 1;

  if (prior.length >= 3 && span >= 7) {
    // A personal best for one app beats a general remark.
    for (const g of [...cur.groups].sort((a, b) => b.n - a.n)) {
      if (g.n < 3) continue;
      const before = prior.map(([, t]) => t.groups.find((x) => x.label === g.label)?.n ?? 0);
      if (before.filter((n) => n > 0).length >= 2 && g.n > Math.max(...before)) {
        return { text: `Your biggest ${g.label} day in ${spanWords(span)}`, headline: `Biggest ${g.label} day in ${spanWords(span)}` };
      }
    }
    if (cur.taps >= 4 && cur.taps > Math.max(...prior.map(([, t]) => t.taps))) {
      return { text: `Your busiest day in ${spanWords(span)}`, headline: `Busiest day in ${spanWords(span)}` };
    }
  }
  const prev = totals.get(addDays(day, -1));
  if (prev && prev.taps >= 2 && cur.taps >= prev.taps * 1.5) return { text: `Up from ${prev.taps} yesterday` };
  // Which active day of the last 7 this is.
  let inWeek = 1;
  for (let i = 1; i <= 6; i++) if ((totals.get(addDays(day, -i))?.taps ?? 0) > 0) inWeek++;
  if (inWeek === 7) return { text: "Every day this week" };
  if (inWeek === 5) return { text: "5 of the last 7 days" };
  return null;
}
