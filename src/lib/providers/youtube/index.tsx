import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedEvent, Provider } from "../types";
import { fetchYtChannel, fetchYtVideos, type YtChannel, type YtVideo } from "./api";

const RED = "#ff0000";
const TWO_WEEKS = 14 * 86_400_000;

export interface YtData { channel: YtChannel; videos: YtVideo[] }

// Remember handle -> channel id on warm servers so syncs don't reload the channel page.
const idCache = new Map<string, string>();

export const youtube: Provider<YtData> = {
  id: "youtube",
  name: "YouTube",
  accent: RED,
  accountLabel: "YouTube channel (@handle)",
  accountPlaceholder: "e.g. @mkbhd",
  wantsContext: true,
  normalizeAccount(input) {
    const raw = input.trim();
    const url = raw.match(/youtube\.com\/(@[\w.-]+|channel\/(UC[\w-]{22}))/i);
    if (url) return url[2] ?? url[1].toLowerCase();
    if (/^UC[\w-]{22}$/.test(raw)) return raw;
    return `@${raw.replace(/^@/, "").toLowerCase()}`;
  },
  validateAccount(input) {
    const a = this.normalizeAccount(input);
    if (/^UC[\w-]{22}$/.test(a) || /^@[\w.-]{3,30}$/.test(a)) return null;
    return "Enter your channel's @handle, like @mkbhd, or paste its link.";
  },

  async fetchAccount(account) {
    try {
      const channel = await fetchYtChannel(account);
      if (!channel) return { ok: false, error: "not_found", message: "No YouTube channel with that handle." };
      const videos = await fetchYtVideos(channel.channelId).catch(() => []);
      return {
        ok: true,
        identity: { username: channel.handle ?? channel.channelId, displayName: channel.name, avatarUrl: channel.avatar ?? undefined, profileUrl: channel.url },
        highlights: videos[0] ? [{ label: "Latest video", value: videos[0].title }] : [],
        data: { channel, videos },
      };
    } catch {
      return { ok: false, error: "upstream_error", message: "YouTube couldn't be reached right now." };
    }
  },

  async fetchEvents(account, ctx): Promise<FeedEvent[]> {
    let id = /^UC[\w-]{22}$/.test(account) ? account : idCache.get(account) ?? null;
    if (!id) {
      const fromItems = ctx?.recent.map((r) => r.payload?.channelId).find((v): v is string => typeof v === "string" && /^UC[\w-]{22}$/.test(v));
      id = fromItems ?? (await fetchYtChannel(account))?.channelId ?? null;
    }
    if (!id) return [];
    idCache.set(account, id);
    const channelId = id;
    const now = Date.now();
    return (await fetchYtVideos(channelId))
      .filter((v) => now - Date.parse(v.publishedAt) < TWO_WEEKS)
      .map((v) => ({
        externalId: `video:${v.id}`,
        kind: "video",
        title: v.title,
        detail: v.views ? `${v.views.toLocaleString("en-US")} views` : undefined,
        payload: { url: v.url, thumb: v.thumb, channelId },
        occurredAt: new Date(v.publishedAt).toISOString(),
      }));
  },

  renderEvent: (item) => (
    <EventBlock
      accent={RED}
      art={typeof item.payload.thumb === "string" ? item.payload.thumb : undefined}
      icon="▶️"
      wide
      eyebrow="New video"
      title={item.title}
      sub={item.detail}
      href={typeof item.payload.url === "string" ? item.payload.url : undefined}
    />
  ),

  renderSection: (data) => (
    <ul className="grid gap-2">
      {data.videos.slice(0, 3).map((v) => (
        <li key={v.id}>
          <a href={v.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-2)] px-4 py-3 text-sm">
            <span className="truncate font-medium">{v.title}</span>
            {v.views != null && <span className="shrink-0 text-[var(--muted)]">{v.views.toLocaleString("en-US")} views</span>}
          </a>
        </li>
      ))}
      {!data.videos.length && <li className="text-sm text-[var(--muted)]">No uploads yet.</li>}
    </ul>
  ),
};
