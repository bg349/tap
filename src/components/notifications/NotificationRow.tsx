"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/feed/Avatar";
import { addComment } from "@/lib/social/comments";
import { markNotificationRead } from "@/lib/notifications/actions";
import { acceptFriendRequest, removeFriendship } from "@/lib/social/actions";
import { joinInPhrase, tapBackPhrase } from "@/lib/notifications/join";
import { milestoneFor } from "@/lib/tapcap/number";
import { ping } from "./NotificationsLive";

export interface RowData {
  id: string;
  type: "friend_request" | "friend_accepted" | "reaction" | "comment" | "join_in" | "join_back" | "tapcap";
  read: boolean;
  ago: string;
  name: string;
  avatarUrl?: string | null;
  handle: string;
  emoji: string | null;
  detail?: string | null;
  itemTitle: string | null;
  itemId?: string | null;
  pendingFriendshipId: string | null;
  /** Reactions to the same post are folded into one row: the other people, and every notification id it stands for. */
  others?: string[];
  ids?: string[];
}

function tapcapMilestone(detail?: string | null): string | null {
  const ms = /^milestone:(\d+)$/.exec(detail ?? "");
  const m = ms ? milestoneFor(Number(ms[1])) : null;
  return m ? `${m.emoji} TapCap No. ${m.n}, ${m.label.toLowerCase()}.` : null;
}

/** One-line reply to a comment, sent as a comment on the same post. */
function QuickReply({ n, run }: { n: RowData; run: (fn: () => Promise<unknown>) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(`@${n.handle} `);
  const [state, setState] = useState<"idle" | "sent" | string>("idle");
  const [pending, start] = useTransition();
  if (!n.itemId) return null;
  if (state === "sent")
    return (
      <p className="mt-2 text-sm text-[var(--muted)]">
        Sent ✓ <Link href={`/p/${n.itemId}`} className="font-semibold text-[var(--brand-text)] hover:underline">See the thread</Link>
      </p>
    );
  if (!open)
    return (
      <div className="mt-2 flex gap-2 text-sm">
        <button type="button" onClick={() => setOpen(true)} className="h-9 rounded-full border border-[var(--border)] px-4 font-semibold">Reply</button>
        <Link href={`/p/${n.itemId}`} className="inline-flex h-9 items-center rounded-full px-3 text-[var(--muted)] hover:bg-[var(--surface-2)]">Open post</Link>
      </div>
    );
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (pending || body.length <= n.handle.length + 1) return;
    start(async () => {
      const res = await addComment(n.itemId!, body);
      if (res.error) setState(res.error);
      else {
        setState("sent");
        run(() => markNotificationRead(n.id));
      }
    });
  };
  return (
    <form onSubmit={send} className="mt-2">
      <div className="flex items-end gap-2">
        <textarea
          ref={(el) => { if (el && document.activeElement !== el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 500))}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }}
          rows={2}
          aria-label={`Reply to ${n.name}`}
          className="min-h-10 flex-1 resize-none rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--brand)]"
        />
        <button type="submit" disabled={pending || text.trim().length <= n.handle.length + 1} className="h-10 rounded-full bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-ink)] disabled:opacity-40">Send</button>
      </div>
      {state !== "idle" && <p role="alert" className="mt-1 text-xs text-[var(--brand-text)]">{state}</p>}
    </form>
  );
}

export function NotificationRow({ n }: { n: RowData }) {
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<unknown>) => start(async () => { await fn(); ping(); });
  const markRead = () => run(async () => { for (const id of n.ids ?? [n.id]) await markNotificationRead(id); });

  const text =
    n.type === "tapcap" ? (
      <>{tapcapMilestone(n.detail) ?? "Your TapCap is ready."} <Link href="/tapcap" className="font-semibold text-[var(--brand-text)] hover:underline">See it and share →</Link></>
    ) : n.type === "friend_request" ? (
      <>wants to be friends.</>
    ) : n.type === "friend_accepted" ? (
      <>accepted your friend request.</>
    ) : n.type === "join_in" ? (
      <>{joinInPhrase(n.detail)}.</>
    ) : n.type === "join_back" ? (
      <>{tapBackPhrase}</>
    ) : n.type === "comment" ? (
      <>
        commented{n.detail ? <> “{n.detail}”</> : ""} on {n.itemTitle ? <>“{n.itemTitle}”</> : "your tap"}.
      </>
    ) : (
      <>
        {n.others?.length ? <>{n.others.length === 1 ? `and ${n.others[0]}` : `and ${n.others.length} others`} </> : null}
        reacted {n.emoji} to {n.itemTitle ? <>“{n.itemTitle}”</> : "your tap"}.
      </>
    );

  return (
    <li className={`flex items-start gap-3 border-l-[3px] px-4 py-3.5 transition-colors ${n.read ? "border-transparent" : "border-[var(--brand)] bg-[var(--brand)]/[0.06]"} ${busy ? "opacity-60" : ""}`}>
      <Link href={`/u/${n.handle}`} className="shrink-0" aria-hidden tabIndex={-1} onClick={() => !n.read && markRead()}>
        <Avatar name={n.name} src={n.avatarUrl} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-snug [overflow-wrap:anywhere]">
          <Link href={`/u/${n.handle}`} className="font-semibold hover:underline" onClick={() => !n.read && markRead()}>
            {n.name}
          </Link>{" "}
          {text} <span className="whitespace-nowrap text-sm text-[var(--muted)]">{n.ago}</span>
        </p>
        {n.type === "comment" && <QuickReply n={n} run={run} />}
        {n.type === "reaction" && n.itemId && (
          <Link href={`/p/${n.itemId}`} className="mt-1.5 inline-block text-sm font-semibold text-[var(--brand-text)] hover:underline">Open post</Link>
        )}
        {n.type === "friend_request" && n.pendingFriendshipId && (
          <div className="mt-2.5 flex gap-2">
            <button
              disabled={busy}
              onClick={() => run(() => acceptFriendRequest(n.pendingFriendshipId!))}
              className="h-9 rounded-full bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-ink)]"
            >
              Accept
            </button>
            <button
              disabled={busy}
              onClick={() => run(() => removeFriendship(n.pendingFriendshipId!))}
              className="h-9 rounded-full border border-[var(--border)] px-4 text-sm text-[var(--muted)]"
            >
              Decline
            </button>
          </div>
        )}
        {n.type === "friend_request" && !n.pendingFriendshipId && (
          <p className="mt-1 text-sm text-[var(--muted)]">Handled</p>
        )}
      </div>
      {!n.read && (
        <button
          disabled={busy}
          onClick={markRead}
          aria-label="Mark as read"
          title="Mark as read"
          className="mt-1.5 grid size-6 shrink-0 place-items-center rounded-full hover:bg-[var(--surface-2)]"
        >
          <span className="size-2.5 rounded-full bg-[var(--brand)]" />
        </button>
      )}
    </li>
  );
}
