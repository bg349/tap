import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { duolingoIcon } from "./flags";
import { CartoonFlag, hasCartoonFlag } from "./CartoonFlag";
import { streakMark } from "../milestones";
import { fetchDuolingoProfile, type DuolingoProfile } from "./api";

const GREEN = "#58cc02";

export const duolingo: Provider<DuolingoProfile> = {
  id: "duolingo",
  name: "Duolingo",
  accent: GREEN,
  accountLabel: "Duolingo username",
  accountPlaceholder: "e.g. luis",
  normalizeAccount(input) {
    const fromUrl = input.match(/duolingo\.com\/profile\/([^/?#]+)/i)?.[1];
    return decodeURIComponent(fromUrl ?? input).trim().replace(/^@/, "").toLowerCase();
  },
  validateAccount(input) {
    const u = this.normalizeAccount(input);
    if (!u) return "Enter a username.";
    if (!/^[a-z0-9_.-]{2,40}$/.test(u)) return "That doesn't look like a Duolingo username.";
    return null;
  },

  async fetchAccount(username) {
    try {
      const p = await fetchDuolingoProfile(username);
      if (!p) return { ok: false, error: "not_found", message: "No Duolingo account with that username." };
      return {
        ok: true,
        identity: {
          username: p.username,
          displayName: p.name,
          avatarUrl: p.avatar ?? undefined,
          profileUrl: p.url,
          joinedAt: p.createdAt ?? undefined,
        },
        highlights: [{ label: "Day streak", value: String(p.streak) }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "Duolingo couldn't be reached right now." };
    }
  },

  async fetchEvents(username): Promise<FeedEvent[]> {
    const p = await fetchDuolingoProfile(username);
    if (!p?.lastPracticeDate) return [];
    const day = p.lastPracticeDate.slice(0, 10);
    const now = new Date();
    const age = now.getTime() - Date.parse(`${day}T12:00:00Z`);
    if (!(age < 7 * 86_400_000)) return [];
    const today = now.toISOString().slice(0, 10) === day;
    // Prefer the active course (chess, math, music are courses too); the highest-XP one hid chess lessons.
    const active = p.courses.find((c) => c.id && c.id === p.currentCourseId) ?? p.courses[0];
    const lang = active?.title;
    return [
      {
        externalId: `practice:${day}`, // one per day practiced
        kind: "practice",
        title: lang ? `Practiced ${lang}` : "Practiced on Duolingo",
        // "0-day streak" reads like a scolding, so a streak under 2 days is left out and the XP speaks alone.
        detail: [p.streak >= 2 ? `${p.streak}-day streak` : null, `${p.totalXp.toLocaleString("en-US")} XP`].filter(Boolean).join(" · "),
        payload: { streak: p.streak, totalXp: p.totalXp, language: lang ?? null },
        occurredAt: (today ? now : new Date(`${day}T12:00:00Z`)).toISOString(),
      },
    ];
  },

  renderEvent: (item) => {
    const { language, streak } = (item.payload ?? {}) as { language?: string | null; streak?: unknown };
    const mark = typeof streak === "number" ? streakMark(streak) : null;
    return <EventBlock accent={GREEN} eyebrow={mark ? `${mark} days in a row` : undefined} icon={duolingoIcon(language)} tile={hasCartoonFlag(language) ? <CartoonFlag language={language} size={60} /> : undefined} title={item.title} sub={item.detail} />;
  },

  renderSection: (data) => (
    <ul className="grid gap-2">
      <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
        <span className="text-[var(--muted)]">Day streak</span>
        <span className="font-semibold tabular-nums">🔥 {data.streak}</span>
      </li>
      <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
        <span className="text-[var(--muted)]">Total XP</span>
        <span className="font-semibold tabular-nums">{data.totalXp.toLocaleString("en-US")}</span>
      </li>
      {data.courses.slice(0, 4).map((c) => (
        <li key={c.title} className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">{c.title}</span>
          <span className="font-semibold tabular-nums">{c.xp.toLocaleString("en-US")} XP</span>
        </li>
      ))}
    </ul>
  ),
};
