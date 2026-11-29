import { EventBlock } from "@/components/feed/EventBlock";
import { isLive } from "@/components/feed/activity";
import type { FeedEvent, Provider } from "../types";
import { fetchTwitchClips, fetchTwitchProfile, fetchTwitchVideos, type TwitchProfile } from "./api";

const WINDOW_DAYS = 14;
const PURPLE = "#9146ff";

const hm = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.max(1, Math.round(s / 60))}m`);

export const twitch: Provider<TwitchProfile> = {
  id: "twitch",
  name: "Twitch",
  accent: PURPLE,
  accountLabel: "Twitch username",
  accountPlaceholder: "e.g. shroud",
  normalizeAccount(input) {
    const fromUrl = input.match(/twitch\.tv\/([^/?#]+)/i)?.[1];
    return decodeURIComponent(fromUrl ?? input).trim().replace(/^@/, "").toLowerCase();
  },
  validateAccount(input) {
    const u = this.normalizeAccount(input);
    if (!u) return "Enter a username.";
    if (!/^[a-z0-9_]{3,25}$/.test(u)) return "That doesn't look like a Twitch username.";
    return null;
  },

  async fetchAccount(username) {
    try {
      const p = await fetchTwitchProfile(username);
      if (!p) return { ok: false, error: "not_found", message: "No Twitch channel with that username." };
      return {
        ok: true,
        identity: {
          username: p.login,
          displayName: p.displayName,
          avatarUrl: p.avatar,
          profileUrl: p.url,
          joinedAt: p.createdAt ?? undefined,
        },
        highlights: p.live ? [{ label: "Live now", value: `${p.live.viewers.toLocaleString("en-US")} watching` }] : [],
        data: p,
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "Twitch couldn't be reached right now." };
    }
  },

  async fetchEvents(username): Promise<FeedEvent[]> {
    const now = Date.now();
    const since = now - WINDOW_DAYS * 86_400_000;
    const p = await fetchTwitchProfile(username);
    if (!p) return [];
    const events: FeedEvent[] = [];
    if (p.live) {
      events.push({
        externalId: `live:${p.live.startedAt}:${new Date(now).toISOString().slice(0, 13)}`, // at most one per hour
        kind: "live",
        title: p.live.title || "Streaming on Twitch",
        detail: [p.live.game, `${p.live.viewers.toLocaleString("en-US")} watching`].filter(Boolean).join(" · "),
        payload: { url: p.url, game: p.live.game, viewers: p.live.viewers },
        occurredAt: new Date(now).toISOString(),
      });
    }
    const [videos, clips] = await Promise.all([fetchTwitchVideos(p.id).catch(() => []), fetchTwitchClips(p.id, since).catch(() => [])]);
    for (const v of videos.filter((x) => x.at >= since)) {
      events.push({
        externalId: `vod:${v.id}`,
        kind: "broadcast",
        title: v.title || "Streamed on Twitch",
        detail: `${hm(v.seconds)} stream · ${v.views.toLocaleString("en-US")} views`,
        payload: { url: v.url, seconds: v.seconds, views: v.views },
        occurredAt: new Date(v.at).toISOString(),
      });
    }
    for (const c of clips) {
      events.push({
        externalId: `clip:${c.id}`,
        kind: "clip",
        title: c.title || "New clip",
        detail: `Clip · ${c.views.toLocaleString("en-US")} views`,
        payload: { url: c.url, views: c.views },
        occurredAt: new Date(c.at).toISOString(),
      });
    }
    return events;
  },

  renderEvent: (item) => {
    const url = typeof item.payload.url === "string" ? item.payload.url : undefined;
    const live = isLive("twitch", item.kind, item.occurredAt, item.now);
    return <EventBlock accent={PURPLE} icon={item.kind === "clip" ? "✂" : "▶"} live={live} eyebrow={live ? "Live now" : undefined} title={item.title} sub={item.detail} href={url} />;
  },

  renderSection: (data) => (
    <ul className="grid gap-2">
      {data.live && (
        <li className="rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <div className="font-semibold">Live now · {data.live.viewers.toLocaleString("en-US")} watching</div>
          <div className="truncate text-[var(--muted)]">{[data.live.title, data.live.game].filter(Boolean).join(" · ")}</div>
        </li>
      )}
      {data.broadcasterType && (
        <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">Status</span>
          <span className="font-semibold capitalize">{data.broadcasterType}</span>
        </li>
      )}
      {data.createdAt && (
        <li className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="text-[var(--muted)]">On Twitch since</span>
          <span className="font-semibold">{new Date(data.createdAt * 1000).getFullYear()}</span>
        </li>
      )}
    </ul>
  ),
};
