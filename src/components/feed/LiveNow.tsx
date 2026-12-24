import Link from "next/link";
import type { FeedPost } from "@/lib/feed/queries";
import { timeAgo } from "@/lib/feed/time";
import { getProvider } from "@/lib/providers/registry";
import { robloxArt } from "@/lib/providers/roblox/art";
import { Avatar } from "./Avatar";
import { Equalizer } from "./EventBlock";
import { isLive, verbFor } from "./activity";
import { LivePill } from "./LivePill";
import { LiveSince } from "./LiveSince";
import { ProviderIcon } from "@/components/ProviderIcon";
import { OpenLink, joinLink } from "@/components/social/OpenLink";

/** Friends who are doing something right now (fresh live-kind rows only): one post per friend. */
export function livePosts(posts: FeedPost[], now: number, myId: string) {
  const seen = new Set<string>();
  return posts.filter((p) => {
    if (p.author.id === myId || seen.has(p.author.id) || !isLive(p.source, p.kind, p.occurredAt, now)) return false;
    seen.add(p.author.id);
    return true;
  });
}

export function LiveNow({ posts, now, myId }: { posts: FeedPost[]; now: number; myId: string }) {
  const live = livePosts(posts, now, myId);
  return (
    <section aria-label="Live now" className="rounded-3xl bg-[var(--fg)] p-4 text-[var(--bg)] shadow-[0_0_0_2px_var(--brand),0_8px_30px_-12px_var(--brand)]">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight"><Equalizer />Live now</h2>
        <LivePill inverse label={live.length ? `${live.length} active` : "quiet"} />
      </div>
      {live.length === 0 ? (
        <p className="mt-2 text-sm opacity-70">No one&apos;s live this minute. When a friend starts playing or listening, they light up here.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {live.map((p) => (
            <li key={p.author.id} className="flex items-center gap-2 rounded-2xl bg-[color-mix(in_srgb,var(--bg)_10%,transparent)] pr-2.5 transition-colors hover:bg-[color-mix(in_srgb,var(--bg)_16%,transparent)]">
              <Link
                href={`/u/${p.author.handle}`}
                className="flex min-w-0 flex-1 items-center gap-3 p-2.5"
              >
                <Avatar name={p.author.displayName} src={p.author.avatarUrl} size={40} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold">{p.author.displayName}</span>
                  {p.title && <span className="block truncate text-xs font-medium">{p.title}</span>}
                  {p.caption && <span className="block truncate text-xs italic opacity-90">&ldquo;{p.caption}&rdquo;</span>}
                  <span className="block truncate text-xs opacity-70">
                    <ProviderIcon source={p.source} title={p.title} image={p.source === "roblox" && (p.kind === "playing" || p.kind === "played") ? robloxArt(p.payload) : null} className="size-4" /> {getProvider(p.source)?.name ?? p.source} · {p.source === "roblox" && p.kind === "playing" && typeof p.payload.start === "number" ? (
                      <>Playing {p.title} for <LiveSince start={p.payload.start} /></>
                    ) : (
                      <>{verbFor(p.source, p.kind)} · {timeAgo(p.occurredAt, now)}</>
                    )}
                  </span>
                </span>
              </Link>
              {joinLink(p.payload) && <OpenLink href={joinLink(p.payload)!} source={p.source} name={p.author.displayName} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
