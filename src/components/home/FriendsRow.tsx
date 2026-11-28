"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Story } from "@/lib/feed/stories";
import { StoryViewer } from "@/components/stories/StoryViewer";
import { Avatar } from "./Avatar";

export type Friend = {
  id: string;
  handle: string;
  name: string;
  avatarUrl?: string | null;
  /** Active in the last few minutes (green dot). */
  active: boolean;
  /** Posted in the last day (colored ring). */
  hasNew: boolean;
};

const SEEN_KEY = "tap_story_seen";
function readSeen(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}"); } catch { return {}; }
}

export function FriendsRow({
  me,
  friends,
  stories = [],
}: {
  me: { name: string; avatarUrl?: string | null };
  friends: Friend[];
  stories?: Story[];
}) {
  const [seen, setSeen] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setSeen(readSeen()), 0);
    return () => clearTimeout(t);
  }, []);

  const byId = new Map(stories.map((s, i) => [s.userId, i]));
  const markSeen = (s: Story) => {
    setSeen((cur) => {
      const next = { ...cur, [s.userId]: s.sig };
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  return (
    <section aria-label="Friends">
      <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <li className="shrink-0">
          {(() => {
            const idx = byId.get("__me__");
            const story = idx === undefined ? null : stories[idx];
            const unseen = story && seen[story.userId] !== story.sig;
            const inner = (
              <>
                <span className="relative">
                  <span
                    className={`block rounded-[1.6rem] p-[3px] ${
                      story ? (unseen ? "bg-[var(--brand)] story-halo" : "border-2 border-[var(--border)]") : "border-2 border-dashed border-[var(--border)]"
                    }`}
                  >
                    <span className="block overflow-hidden rounded-[1.4rem] border-2 border-[var(--bg)]">
                      <Avatar name={me.name} src={me.avatarUrl} className="size-14" />
                    </span>
                  </span>
                  {!story && (
                    <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-[var(--brand)] text-sm leading-none font-bold text-[var(--brand-ink)]">
                      +
                    </span>
                  )}
                </span>
                <span className="w-full truncate text-center text-xs text-[var(--muted)]">You</span>
              </>
            );
            return story ? (
              <button type="button" onClick={() => setOpen(idx!)} aria-label="View your daily recap" className="flex w-16 flex-col items-center gap-1.5">
                {inner}
              </button>
            ) : (
              <Link href="/friends" className="flex w-16 flex-col items-center gap-1.5">{inner}</Link>
            );
          })()}
        </li>
        {friends.map((f) => {
          const idx = byId.get(f.id);
          const story = idx === undefined ? null : stories[idx];
          const unseen = story && seen[story.userId] !== story.sig;
          const ring = story
            ? unseen
              ? "bg-[var(--brand)] story-halo"
              : "border-2 border-[var(--border)]"
            : f.hasNew
              ? "bg-[var(--brand)] story-halo"
              : "border-2 border-[var(--border)]";
          const body = (
            <>
              <span className="relative">
                <span className={`block rounded-[1.6rem] p-[3px] ${ring}`}>
                  <span className="block overflow-hidden rounded-[1.4rem] border-2 border-[var(--bg)]">
                    <Avatar name={f.name} src={f.avatarUrl} className="size-14" />
                  </span>
                </span>
                {story && unseen && (
                  <span className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full border-2 border-[var(--bg)] bg-[var(--brand)] px-1 text-[10px] leading-4 font-bold text-[var(--brand-ink)]">{story.slides.length}</span>
                )}
                {f.active && (
                  <span title="Active now" className="absolute right-0.5 bottom-0.5 size-4 rounded-full border-2 border-[var(--bg)] bg-[var(--win)]" />
                )}
              </span>
              <span className="w-full truncate text-center text-xs">{f.name}</span>
            </>
          );
          return (
            <li key={f.id} className="shrink-0">
              {story ? (
                <button type="button" onClick={() => setOpen(idx!)} aria-label={`View ${f.name}'s daily recap`} className="flex w-16 flex-col items-center gap-1.5">
                  {body}
                </button>
              ) : (
                <Link href={`/u/${encodeURIComponent(f.handle)}`} className="flex w-16 flex-col items-center gap-1.5">{body}</Link>
              )}
            </li>
          );
        })}
      </ul>
      {friends.length === 0 && (
        <p className="mt-1 text-xs text-[var(--muted)]">Add friends and the ones who are active right now show up here.</p>
      )}
      {open !== null && (
        <StoryViewer
          stories={stories}
          start={open}
          onSeen={markSeen}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
