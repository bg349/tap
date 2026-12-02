import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { fetchMastoPosts, fetchMastoProfile, parseAcct, type MastoProfile } from "./api";

const PURPLE = "#6364ff";
const WEEK = 7 * 86_400_000;

export const mastodon: Provider<MastoProfile> = {
  id: "mastodon",
  name: "Mastodon",
  accent: PURPLE,
  accountLabel: "Mastodon address",
  accountPlaceholder: "e.g. alice@mastodon.social",
  normalizeAccount(input) {
    const url = input.trim().match(/^https?:\/\/([^/]+)\/@([A-Za-z0-9_.-]+)/i);
    return (url ? `${url[2]}@${url[1]}` : input.trim().replace(/^@/, "")).toLowerCase();
  },
  validateAccount(input) {
    const a = this.normalizeAccount(input);
    if (!a) return "Enter your address.";
    if (!parseAcct(a)) return "That doesn't look like a Mastodon address (like alice@mastodon.social).";
    return null;
  },

  async fetchAccount(acct) {
    try {
      const p = await fetchMastoProfile(acct);
      if (!p) return { ok: false, error: "not_found", message: "No Mastodon account with that address." };
      return {
        ok: true,
        identity: { username: p.acct, displayName: p.name, avatarUrl: p.avatar ?? undefined, profileUrl: p.url, joinedAt: p.createdAt ?? undefined },
        highlights: [{ label: "Followers", value: p.followers.toLocaleString("en-US") }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "That Mastodon server couldn't be reached right now." };
    }
  },

  async fetchEvents(acct): Promise<FeedEvent[]> {
    const p = await fetchMastoProfile(acct);
    if (!p) return [];
    const now = Date.now();
    return (await fetchMastoPosts(p))
      .filter((s) => now - Date.parse(s.createdAt) < WEEK)
      .map((s) => ({
        externalId: `post:${p.host}:${s.id}`,
        kind: "post",
        title: s.text.length > 160 ? `${s.text.slice(0, 157)}…` : s.text,
        detail: [s.likes && `${s.likes} like${s.likes === 1 ? "" : "s"}`, s.boosts && `${s.boosts} boost${s.boosts === 1 ? "" : "s"}`].filter(Boolean).join(" · ") || undefined,
        payload: { url: s.url, likes: s.likes, boosts: s.boosts },
        occurredAt: new Date(s.createdAt).toISOString(),
      }));
  },

  renderEvent: (item) => <EventBlock accent={PURPLE} icon="🐘" eyebrow="Mastodon" title={item.title} sub={item.detail} href={typeof item.payload.url === "string" ? item.payload.url : undefined} />,

  renderSection: (data) => (
    <ul className="grid gap-2">
      {[["Followers", data.followers], ["Following", data.following], ["Posts", data.posts]].map(([l, v]) => (
        <li key={l as string} className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">{l}</span>
          <span className="font-semibold tabular-nums">{(v as number).toLocaleString("en-US")}</span>
        </li>
      ))}
    </ul>
  ),
};
