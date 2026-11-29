import { isLive } from "@/components/feed/activity";
import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedItem } from "../types";

/** One Xbox row in the feed: a game being played now, or one played recently. */
export function XboxEvent({ item }: { item: FeedItem }) {
  const image = typeof item.payload.image === "string" ? item.payload.image : null;
  const live = isLive("xbox", item.kind, item.occurredAt, item.now);
  return <EventBlock accent="#107c10" art={image} icon="🎮" live={live} eyebrow={live ? "Playing now" : undefined} title={item.title} sub={item.detail} />;
}
