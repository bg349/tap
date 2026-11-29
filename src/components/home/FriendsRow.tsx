"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Story } from "@/lib/feed/stories";
import { TapcapDrop } from "./TapcapDrop";
import { dayKey } from "@/lib/feed/streaks";
import { isTapcapOpen } from "@/lib/tapcap/schedule";

import { Avatar } from "./Avatar";
import dynamic from "next/dynamic";

// Only needed once someone opens a story, so keep it out of the first-load bundle.
const StoryViewer = dynamic(() => import("@/components/stories/StoryViewer").then((m) => m.StoryViewer), { ssr: false });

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
  me: { name: string; avatarUrl?: string | null; handle?: string | null };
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
  // old "/?tapcap=1" links (older notifications) now go to the TapCap page.
  const router = useRouter();
  const wantsTapcap = useSearchParams().get("tapcap") !== null;
  useEffect(() => {
    if (!wantsTapcap) return;
    router.replace("/tapcap");
  }, [wantsTapcap, router]);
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
                    className={`block rounded-full p-[3px] ${
                      story ? (unseen ? "bg-gradient-to-tr from-[var(--brand)] to-amber-400" : "border-2 border-[var(--border)]") : "border-2 border-dashed border-[var(--border)]"
                    }`}
                  >
                    <span className="block rounded-full border-2 border-[var(--bg)]">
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
              <button type="button" onClick={() => {
                // Before 8 PM your TapCap is closed: the TapCap page shows the countdown.
                const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
                const nowMs = Date.now();
                if (!isTapcapOpen(story.day ?? dayKey(nowMs, tz), nowMs, tz)) router.push("/tapcap"); else setOpen(idx!);
              }} aria-label="View your TapCap" className="flex w-16 flex-col items-center gap-1.5">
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
              ? "bg-gradient-to-tr from-[var(--brand)] to-amber-400"
              : "border-2 border-[var(--border)]"
            : f.hasNew
              ? "bg-gradient-to-tr from-[var(--brand)] to-amber-400"
              : "border-2 border-[var(--border)]";
          const body = (
            <>
              <span className="relative">
                <span className={`block rounded-full p-[3px] ${ring}`}>
                  <span className="block rounded-full border-2 border-[var(--bg)]">
                    <Avatar name={f.name} src={f.avatarUrl} className="size-14" />
                  </span>
                </span>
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
                <button type="button" onClick={() => setOpen(idx!)} aria-label={`View ${f.name}'s TapCap`} className="flex w-16 flex-col items-center gap-1.5">
                  {body}
                </button>
              ) : (
                <Link href={`/u/${encodeURIComponent(f.handle)}`} className="flex w-16 flex-col items-center gap-1.5">{body}</Link>
              )}
            </li>
          );
        })}
      </ul>
      <TapcapDrop />
      {friends.length === 0 && (
        <p className="mt-1 text-xs text-[var(--muted)]">Add friends and the ones who are active right now show up here.</p>
      )}
      {open !== null && stories.length > 0 && (
        <StoryViewer
          stories={stories}
          start={Math.min(open, stories.length - 1)}
          onSeen={markSeen}
          me={{ name: me.name, handle: me.handle ?? "" }}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
