import Link from "next/link";
import { timeAgo } from "@/lib/feed/time";
import { summarize } from "@/lib/feed/group";
import type { FeedPost } from "@/lib/feed/queries";
import { getProvider } from "@/lib/providers/registry";
import { StreakChip } from "@/components/streaks/Flame";
import { Avatar } from "./Avatar";
import { isLive, settle } from "./activity";
import { GroupToggle } from "./GroupToggle";
import { GroupVisual, Tile, artistOf } from "./GroupVisual";
import { LivePill } from "./LivePill";
import { Caption } from "./Caption";
import { DeleteItemButton } from "./DeleteItemButton";
import { ReactionBar } from "./ReactionBar";
import { Comments } from "./Comments";
import { ProviderIcon } from "@/components/ProviderIcon";

/** Several same-service posts by one person, collapsed into one card that expands to the originals. */
export function PostGroup({ posts: rawPosts, now, index = 0, isMe = false, viewerId = "" }: { posts: FeedPost[]; now: number; index?: number; isMe?: boolean; viewerId?: string }) {
  const posts = rawPosts.map((p) => settle(p, now));
  const newest = rawPosts[0];
  const provider = getProvider(newest.source);
  const accent = provider?.accent ?? "var(--draw)";
  const live = isLive(newest.source, newest.kind, newest.occurredAt, now);
  const { headline, detail } = summarize(posts);
  const music = newest.source === "lastfm" || newest.source === "spotify";
  const artOfPost = (p: FeedPost): string | null => {
    const v = (p.payload as Record<string, unknown> | null)?.imageUrl;
    return typeof v === "string" && v.startsWith("http") ? v : null;
  };
  return (
    <article
      data-live={live || undefined}
      className="post-card rise relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5"
      style={{ animationDelay: `${Math.min(index, 8) * 70}ms`, "--accent": accent } as React.CSSProperties}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: live ? "var(--grad-brand)" : `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 20%, transparent))` }} />
      <header className="flex items-center gap-3">
        <Link href={`/u/${newest.author.handle}`} aria-label={newest.author.displayName}>
          <Avatar name={newest.author.displayName} src={newest.author.avatarUrl} size={44} className="avatar-ring" />
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[15px]">
            <Link href={`/u/${newest.author.handle}`} className="font-semibold hover:underline">{isMe ? "You" : newest.author.displayName}</Link>{" "}<StreakChip days={newest.author.streak} />{newest.author.streak >= 2 ? " " : ""}
            <span className="text-[var(--muted)]">{headline}</span>
          </p>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
             <ProviderIcon source={newest.source} className="size-5" />
            {provider?.name ?? newest.source} · {timeAgo(newest.occurredAt, now)}
          </div>
        </div>
        {live && <LivePill />}
      </header>
      <GroupVisual posts={posts} detail={detail} accent={accent} live={live} />
      <Caption itemId={newest.id} authorId={newest.author.id} caption={newest.caption} isMe={isMe} className="mt-3" />
      <div className="mt-3">
        <ReactionBar itemId={newest.id} reactions={newest.reactions} />
      </div>
      <Comments itemId={newest.id} ownerId={newest.author.id} viewerId={viewerId} initialCount={newest.commentCount} />
      <GroupToggle count={posts.length} noun={music ? "tracks" : undefined} flat>
        {posts.map((p) => music ? (
          <div key={p.id} className="flex items-center gap-3 rounded-xl px-1 py-1">
            <Tile src={artOfPost(p)} label={p.title} tip={`${p.title}${artistOf(p) ? ` — ${artistOf(p)}` : ""}`} w={44} h={44} accent={accent} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-semibold">{p.title}</p>
              <p className="truncate text-xs text-[var(--muted)]">{artistOf(p)}</p>
            </div>
            <span className="shrink-0 text-[11px] tabular-nums text-[var(--muted)]">{timeAgo(p.occurredAt, now)}</span>
            {isMe && <DeleteItemButton itemId={p.id} />}
          </div>
        ) : (
          <div key={p.id}>
            <div className="mb-1 flex items-center justify-between px-1 text-[11px] text-[var(--muted)]">
              <p>{timeAgo(p.occurredAt, now)}</p>
              {isMe && <DeleteItemButton itemId={p.id} />}
            </div>
            {provider ? provider.renderEvent(p) : <div className="rounded-2xl bg-[var(--surface-2)] p-3 text-sm font-semibold">{p.title}</div>}
          </div>
        ))}
      </GroupToggle>
    </article>
  );
}
