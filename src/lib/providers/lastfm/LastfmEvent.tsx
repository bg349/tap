import { PlayButton } from "@/components/player/PlayButton";
import { EventBlock } from "@/components/feed/EventBlock";
import { isLive } from "@/components/feed/activity";
import type { FeedItem } from "../types";

/** One Last.fm row in the feed: a track playing now or one just scrobbled. */
export function LastfmEvent({ item }: { item: FeedItem }) {
  const live = isLive("lastfm", item.kind, item.occurredAt, item.now);
  const p = item.payload as Record<string, string | null>;
  return (
    <EventBlock
      accent="#d51007"
      art={p.imageUrl}
      icon="♪"
      live={live}
      eyebrow={live ? "Playing now" : undefined}
      title={item.title}
      artTitle={[item.title, item.detail].filter(Boolean).join(" — ")}
      sub={[item.detail, p.album].filter(Boolean).join(" · ")}
      trailing={<PlayButton track={{ title: item.title ?? "", artist: item.detail ?? "", art: p.imageUrl, link: p.url }} size={40} />}
    />
  );
}
