import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { fetchHevyWorkouts } from "./api";
export { describeWorkout } from "./summary";
import { describeWorkout } from "./summary";

const ACCENT = "#2f80ed";
const WEEK = 7 * 86_400_000;

/** Hevy is switched on once its database support is installed (pending-sql/hevy.sql); then set HEVY_ENABLED=1. */
export const hevyEnabled = () => process.env.HEVY_ENABLED === "1";

export const hevy: Provider<{ name: string }> = {
  id: "hevy",
  name: "Hevy",
  accent: ACCENT,
  accountLabel: "Hevy API key",
  accountPlaceholder: "Paste your API key",
  needsSecret: true,
  normalizeAccount: (i) => i.trim(),
  validateAccount: (i) => (/^[A-Za-z0-9-]{16,80}$/.test(i.trim()) ? null : "That doesn't look like a Hevy API key."),

  async fetchAccount(name) {
    return {
      ok: true,
      identity: { username: name, displayName: name, profileUrl: `https://hevy.com/user/${encodeURIComponent(name)}` },
      highlights: [],
      data: { name },
    };
  },

  async fetchEvents(_account, ctx): Promise<FeedEvent[]> {
    if (!ctx?.secret) throw new Error("no Hevy key stored");
    const now = Date.now();
    return (await fetchHevyWorkouts(ctx.secret))
      .filter((w) => now - Date.parse(w.startTime) < WEEK)
      .map((w) => ({
        externalId: `workout:${w.id}`,
        kind: "workout",
        title: w.title,
        detail: describeWorkout(w),
        payload: { exercises: w.exercises, sets: w.sets, volumeKg: w.volumeKg, minutes: w.minutes, top: w.top },
        occurredAt: new Date(w.startTime).toISOString(),
      }));
  },

  renderEvent: (item) => {
    const top = Array.isArray(item.payload.top) ? (item.payload.top as string[]).join(", ") : "";
    return <EventBlock accent={ACCENT} icon="🏋️" eyebrow="Hevy" title={item.title} sub={item.detail} extra={top ? <span className="text-xs text-[var(--muted)]">{top}</span> : undefined} />;
  },

  renderSection: (data) => (
    <p className="text-sm text-[var(--muted)]">
      Lifting log for <span className="font-medium">{data.name}</span>. Recent workouts show in the feed.
    </p>
  ),
};
