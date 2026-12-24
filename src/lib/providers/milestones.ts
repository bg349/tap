/** Small, stateless "worth a smile" checks shared by the app cards. Pure, so tests can import it. */

const HOUR_MARKS = [10, 25, 50, 100, 250, 500, 1000, 2000, 5000];
const STREAK_MARKS = [7, 14, 30, 50, 75, 100, 150, 200, 250, 300, 365, 500, 730, 1000, 1500, 2000, 3000];

/** The biggest hour mark that total playtime crossed during the stretch it grew by `recentMin` minutes, or null. */
export function hoursMilestone(totalMin: number, recentMin: number): number | null {
  if (!(totalMin > 0) || !(recentMin > 0)) return null;
  const before = Math.max(0, totalMin - recentMin);
  let hit: number | null = null;
  for (const h of HOUR_MARKS) if (before < h * 60 && totalMin >= h * 60) hit = h;
  return hit;
}

/** A streak length worth marking (exactly that many days), else null. */
export function streakMark(streak: number): number | null {
  return STREAK_MARKS.includes(streak) ? streak : null;
}

/** How often the first track shows up among `tracks` (title + artist, case-insensitive). 3 or more counts as "on repeat", else null. */
export function repeatCount(tracks: { title: string; artist: string }[]): number | null {
  if (!tracks.length) return null;
  const key = (t: { title: string; artist: string }) => `${t.title}\u0000${t.artist}`.toLowerCase();
  const first = key(tracks[0]);
  const n = tracks.filter((t) => key(t) === first).length;
  return n >= 3 ? n : null;
}
