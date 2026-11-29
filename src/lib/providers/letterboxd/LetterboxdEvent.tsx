import { EventBlock } from "@/components/feed/EventBlock";
import type { FeedItem } from "../types";

/** One Letterboxd row in the feed: a film watched, with poster, stars and any review. */
export function LetterboxdEvent({ item }: { item: FeedItem }) {
  const p = item.payload as { url?: string; poster?: string | null; review?: string | null };
  return (
    <EventBlock
      accent="#00e054"
      art={p.poster}
      poster
      icon="🎬"
      title={item.title}
      sub={item.detail}
      extra={p.review ? <p className="mt-1.5 line-clamp-2 text-sm italic text-[var(--fg)]/80">“{p.review}”</p> : undefined}
      href={p.url}
    />
  );
}
