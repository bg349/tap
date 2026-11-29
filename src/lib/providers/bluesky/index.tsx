import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { fetchBskyPosts, fetchBskyProfile, type BskyProfile } from "./api";

const BLUE = "#1185fe";
const WEEK = 7 * 86_400_000;

export const bluesky: Provider<BskyProfile> = {
  id: "bluesky",
  name: "Bluesky",
  accent: BLUE,
  accountLabel: "Bluesky handle",
  accountPlaceholder: "e.g. alice.bsky.social",
  normalizeAccount(input) {
    const fromUrl = input.match(/bsky\.app\/profile\/([^/?#]+)/i)?.[1];
    return decodeURIComponent(fromUrl ?? input).trim().replace(/^@/, "").toLowerCase();
  },
  validateAccount(input) {
    const h = this.normalizeAccount(input);
    if (!h) return "Enter your handle.";
    if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(h) || h.length > 100) return "That doesn't look like a Bluesky handle (like alice.bsky.social).";
    return null;
  },

  async fetchAccount(handle) {
    try {
      const p = await fetchBskyProfile(handle);
      if (!p) return { ok: false, error: "not_found", message: "No Bluesky account with that handle." };
      return {
        ok: true,
        identity: { username: p.handle, displayName: p.name, avatarUrl: p.avatar ?? undefined, profileUrl: p.url, joinedAt: p.createdAt ?? undefined },
        highlights: [{ label: "Followers", value: p.followers.toLocaleString("en-US") }],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "Bluesky couldn't be reached right now." };
    }
  },

  async fetchEvents(handle): Promise<FeedEvent[]> {
    const posts = await fetchBskyPosts(handle);
    const now = Date.now();
    return posts
      .filter((p) => p.text && now - Date.parse(p.createdAt) < WEEK)
      .map((p) => ({
        externalId: `post:${p.uri}`,
        kind: "post",
        title: p.text.length > 160 ? `${p.text.slice(0, 157)}…` : p.text,
        detail: [p.likes && `${p.likes} like${p.likes === 1 ? "" : "s"}`, p.reposts && `${p.reposts} repost${p.reposts === 1 ? "" : "s"}`].filter(Boolean).join(" · ") || undefined,
        payload: { url: p.url, likes: p.likes, reposts: p.reposts, replies: p.replies },
        occurredAt: new Date(p.createdAt).toISOString(),
      }));
  },

  renderEvent: (item) => <EventBlock accent={BLUE} icon="🦋" eyebrow="Bluesky" title={item.title} sub={item.detail} href={typeof item.payload.url === "string" ? item.payload.url : undefined} />,

  renderSection: (data) => (
    <ul className="grid gap-2">
      {[
        ["Followers", data.followers.toLocaleString("en-US")],
        ["Following", data.following.toLocaleString("en-US")],
        ["Posts", data.posts.toLocaleString("en-US")],
      ].map(([l, v]) => (
        <li key={l} className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">{l}</span>
          <span className="font-semibold tabular-nums">{v}</span>
        </li>
      ))}
    </ul>
  ),
};
