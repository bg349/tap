import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { fetchHnActivity, fetchHnProfile, type HnProfile } from "./api";

const ORANGE = "#ff6600";
const WEEK = 7 * 86_400_000;

export const hackernews: Provider<HnProfile> = {
  id: "hackernews",
  name: "Hacker News",
  accent: ORANGE,
  accountLabel: "Hacker News username",
  accountPlaceholder: "e.g. pg",
  normalizeAccount(input) {
    const fromUrl = input.match(/news\.ycombinator\.com\/user\?id=([^&#\s]+)/i)?.[1];
    // HN usernames are case-sensitive, so keep the case.
    return decodeURIComponent(fromUrl ?? input).trim().replace(/^@/, "");
  },
  validateAccount(input) {
    const u = this.normalizeAccount(input);
    if (!u) return "Enter a username.";
    if (!/^[A-Za-z0-9_-]{2,15}$/.test(u)) return "That doesn't look like a Hacker News username.";
    return null;
  },

  async fetchAccount(username) {
    try {
      const p = await fetchHnProfile(username);
      if (!p) return { ok: false, error: "not_found", message: "No Hacker News account with that username." };
      return {
        ok: true,
        identity: { username: p.username, displayName: p.username, profileUrl: p.url, joinedAt: p.createdAt ?? undefined },
        highlights: [{ label: "Karma", value: p.karma.toLocaleString("en-US") }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "Hacker News couldn't be reached right now." };
    }
  },

  async fetchEvents(username): Promise<FeedEvent[]> {
    const items = await fetchHnActivity(username);
    const now = Date.now();
    return items
      .filter((i) => now - Date.parse(i.createdAt) < WEEK && (i.kind === "story" ? i.title : i.title || i.text))
      .map((i) => ({
        externalId: `${i.kind}:${i.id}`,
        kind: i.kind,
        title: i.kind === "story" ? i.title : `Commented on “${i.title || "a thread"}”`,
        detail: i.kind === "story" ? (i.points ? `${i.points} points` : undefined) : i.text.length > 140 ? `${i.text.slice(0, 137)}…` : i.text || undefined,
        payload: { url: i.url, points: i.points },
        occurredAt: new Date(i.createdAt).toISOString(),
      }));
  },

  renderEvent: (item) => <EventBlock accent={ORANGE} icon={item.kind === "story" ? "📰" : "💬"} eyebrow="Hacker News" title={item.title} sub={item.detail} href={typeof item.payload.url === "string" ? item.payload.url : undefined} />,

  renderSection: (data) => (
    <ul className="grid gap-2">
      {[
        ["Karma", data.karma.toLocaleString("en-US")],
        ...(data.createdAt ? [["Member since", new Date(data.createdAt * 1000).getFullYear().toString()]] : []),
      ].map(([l, v]) => (
        <li key={l} className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">{l}</span>
          <span className="font-semibold tabular-nums">{v}</span>
        </li>
      ))}
    </ul>
  ),
};
