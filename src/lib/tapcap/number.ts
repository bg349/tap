import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * TapCap numbering. "TapCap No. N" is a person's own Nth TapCap (their Nth active day).
 * Beta: there is no global launch date yet. To switch to an official start later, change
 * `tapcapNumbers` below (e.g. skip days before LAUNCH_DAY) and nothing else needs to move.
 */
export const LAUNCH_DAY: string | null = null; // e.g. "2026-12-15" once TapCap officially starts

export type Milestone = { n: number; emoji: string; label: string; blurb: string };

export const MILESTONES: Milestone[] = [
  { n: 1, emoji: "🌱", label: "First TapCap", blurb: "Your very first TapCap." },
  { n: 7, emoji: "🔥", label: "One week", blurb: "7 TapCaps in the books." },
  { n: 10, emoji: "✨", label: "Double digits", blurb: "10 TapCaps and counting." },
  { n: 30, emoji: "🌙", label: "One month", blurb: "30 TapCaps. This is a habit now." },
  { n: 50, emoji: "💎", label: "Fifty", blurb: "50 TapCaps, a proper collection." },
  { n: 100, emoji: "🏆", label: "Centurion", blurb: "100 TapCaps. Legend status." },
  { n: 200, emoji: "🚀", label: "Two hundred", blurb: "200 TapCaps deep." },
  { n: 365, emoji: "👑", label: "A full year", blurb: "365 TapCaps. A whole year of you." },
  { n: 500, emoji: "🌟", label: "Five hundred", blurb: "500 TapCaps. Absurdly dedicated." },
  { n: 1000, emoji: "🪐", label: "One thousand", blurb: "1,000 TapCaps. Hall of fame." },
];

export function milestoneFor(n: number | null | undefined): Milestone | null {
  return n ? MILESTONES.find((m) => m.n === n) ?? null : null;
}

/** The next milestone after n, with how many TapCaps remain. */
export function nextMilestone(n: number): { milestone: Milestone; remaining: number } | null {
  const m = MILESTONES.find((x) => x.n > n);
  return m ? { milestone: m, remaining: m.n - n } : null;
}

/** Header text: "TapCap No. 12 · today". Falls back to the plain label when no number is known. */
export function tapcapLabel(n: number | null | undefined, when: string): string {
  return n ? `TapCap No. ${n} · ${when}` : `TapCap · ${when}`;
}

/** Map of day (YYYY-MM-DD in `tz`) -> that person's TapCap number. Empty if the database function isn't installed yet. */
export async function tapcapNumbers(supabase: SupabaseClient, userId: string, tz: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const { data, error } = await supabase.rpc("tapcap_numbers", { p_user: userId, p_tz: tz });
  if (error || !Array.isArray(data)) return out;
  for (const r of data as { day: string; n: number }[]) out.set(r.day, r.n);
  return out;
}
