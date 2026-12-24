import { isLive } from "@/components/feed/activity";
import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedItem } from "../types";

/** One Xbox row in the feed: a game being played now, or one played recently. */
export function XboxEvent({ item }: { item: FeedItem }) {
  const image = typeof item.payload.image === "string" ? item.payload.image : null;
  const live = isLive("xbox", item.kind, item.occurredAt, item.now);
  const { done, total } = item.payload as { done?: unknown; total?: unknown };
  const finished = typeof done === "number" && typeof total === "number" && total > 0 && done === total;
  return <EventBlock accent="#107c10" art={image} icon="🎮" live={live} eyebrow={live ? "Playing now" : finished ? "Every achievement unlocked" : undefined} title={item.title} sub={item.detail} />;
}
