/** "just started", "23 min", "1h 12m". */
export function fmtDuration(ms: number): string {
  const m = Math.floor(Math.max(0, ms) / 60_000);
  if (m < 1) return "under a minute";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

/** Minutes played for a Roblox row: the stored total once closed, or start-to-last-seen while open. */
export function playMinutes(payload: Record<string, unknown>, occurredAt: string): number {
  if (typeof payload.minutes === "number") return payload.minutes;
  if (typeof payload.start === "number") return Math.max(0, Math.round((new Date(occurredAt).getTime() - payload.start) / 60_000));
  return 0;
}
