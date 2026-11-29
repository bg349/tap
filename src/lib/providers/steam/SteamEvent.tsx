import { isLive } from "@/components/feed/activity";
import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedItem } from "../types";

/** One Steam row in the feed: a game being played now, or recent playtime. */
export function SteamEvent({ item }: { item: FeedItem }) {
  const image = typeof item.payload.image === "string" ? item.payload.image : null;
  const url = typeof item.payload.url === "string" ? item.payload.url : undefined;
  const live = isLive("steam", item.kind, item.occurredAt, item.now);
  return <EventBlock accent="#66c0f4" art={image} icon="🎮" live={live} eyebrow={live ? "Playing now" : undefined} title={item.title} sub={item.detail} href={url} />;
}
