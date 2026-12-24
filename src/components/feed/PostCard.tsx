import Link from "next/link";
import { timeAgo } from "@/lib/feed/time";
import type { FeedPost } from "@/lib/feed/queries";
import { getProvider } from "@/lib/providers/registry";
import { Avatar } from "./Avatar";
import { StreakChip } from "@/components/streaks/Flame";
import { isLive, settle, verbFor } from "./activity";
import { LivePill } from "./LivePill";
import { ReactionBar } from "./ReactionBar";
import { Caption } from "./Caption";
import { Comments } from "./Comments";
import { DeleteItemButton } from "./DeleteItemButton";
import { ProviderIcon } from "@/components/ProviderIcon";

/** One activity post: who, what they did, when, the provider's own rendering, and reactions. */
export function PostCard({ post: raw, now, index = 0, isMe = false, viewerId = "", common, openThread = false }: { post: FeedPost; now: number; index?: number; isMe?: boolean; viewerId?: string; common?: string | null; openThread?: boolean }) {
  const post = settle(raw, now);
  const provider = getProvider(post.source);
  const accent = provider?.accent ?? "var(--draw)";
  const live = isLive(raw.source, raw.kind, raw.occurredAt, now);
  return (
    <article
      data-live={live || undefined}
      className="post-card rise relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] sm:p-5"
      style={{ animationDelay: `${Math.min(index, 8) * 70}ms`, "--accent": accent } as React.CSSProperties}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: live ? "var(--grad-brand)" : `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 20%, transparent))` }} />
      <header className="flex items-center gap-3">
        <Link href={`/u/${post.author.handle}`} aria-label={post.author.displayName}>
          <Avatar name={post.author.displayName} src={post.author.avatarUrl} size={44} className="avatar-ring" />
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[15px]">
            <Link href={`/u/${post.author.handle}`} className="font-semibold hover:underline">
              {isMe ? "You" : post.author.displayName}
            </Link>{" "}
            <StreakChip days={post.author.streak} />{post.author.streak >= 2 ? " " : ""}
            <span className="text-[var(--muted)]">{isMe ? verbFor(post.source, post.kind).replace(/^is /, "are ") : verbFor(post.source, post.kind)}</span>
          </p>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
             <ProviderIcon source={post.source} className="size-5" />
            {provider?.name ?? post.source} · {timeAgo(post.occurredAt, now)}
            {raw.unverified && <span className="rounded-full border border-[var(--border)] px-1.5 py-px text-[10px] font-medium" title="This person linked the account without proving it's theirs">Unverified</span>}
          </div>
        </div>
        {live && <LivePill />}
        {isMe && <DeleteItemButton itemId={post.id} />}
      </header>
      <div className="mt-3">
        {provider ? (
          provider.renderEvent(post)
        ) : (
          <div className="rounded-2xl bg-[var(--surface-2)] p-4 font-semibold">{post.title}</div>
        )}
      </div>
      <Caption itemId={post.id} authorId={post.author.id} caption={raw.caption} isMe={isMe} className="mt-3" />
      {common && !isMe && (
        <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--muted)]"><span aria-hidden>🤝</span>{common}</p>
      )}
      <div className="mt-3">
        <ReactionBar itemId={post.id} reactions={post.reactions} />
      </div>
      <Comments itemId={post.id} ownerId={post.author.id} viewerId={viewerId} initialCount={post.commentCount} latest={post.latestComment} startOpen={openThread} />
    </article>
  );
}
