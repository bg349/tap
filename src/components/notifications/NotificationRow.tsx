"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/feed/Avatar";
import { markNotificationRead } from "@/lib/notifications/actions";
import { acceptFriendRequest, removeFriendship, tapBack } from "@/lib/social/actions";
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
  pendingFriendshipId: string | null;
}

function tapcapMilestone(detail?: string | null): string | null {
  const ms = /^milestone:(\d+)$/.exec(detail ?? "");
  const m = ms ? milestoneFor(Number(ms[1])) : null;
  return m ? `${m.emoji} TapCap No. ${m.n}, ${m.label.toLowerCase()}.` : null;
}

export function NotificationRow({ n }: { n: RowData }) {
  const [busy, start] = useTransition();
  const [replied, setReplied] = useState<null | "sent" | "expired" | "unavailable">(null);
  const run = (fn: () => Promise<unknown>) => start(async () => { await fn(); ping(); });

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
        reacted {n.emoji} to {n.itemTitle ? <>“{n.itemTitle}”</> : "your tap"}.
      </>
    );

  return (
    <li className={`flex items-start gap-3 border-l-[3px] px-4 py-3.5 transition-colors ${n.read ? "border-transparent" : "border-[var(--brand)] bg-[var(--brand)]/[0.06]"} ${busy ? "opacity-60" : ""}`}>
      <Link href={`/u/${n.handle}`} className="shrink-0" onClick={() => !n.read && run(() => markNotificationRead(n.id))}>
        <Avatar name={n.name} src={n.avatarUrl} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-snug [overflow-wrap:anywhere]">
          <Link href={`/u/${n.handle}`} className="font-semibold hover:underline" onClick={() => !n.read && run(() => markNotificationRead(n.id))}>
            {n.name}
          </Link>{" "}
          {text} <span className="whitespace-nowrap text-sm text-[var(--muted)]">{n.ago}</span>
        </p>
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
        {n.type === "join_in" && (
          <div className="mt-2.5">
            <button
              disabled={busy || replied === "sent"}
              onClick={() => run(async () => setReplied(await tapBack(n.id)))}
              className="h-9 rounded-full bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-ink)] disabled:opacity-70"
            >
              {replied === "sent" ? "Tapped back ✓" : "Tap back 👋"}
            </button>
            {replied === "expired" && <span className="ml-2 text-sm text-[var(--muted)]">Too late, that was a while ago.</span>}
            {replied === "unavailable" && <span className="ml-2 text-sm text-[var(--muted)]">Couldn&apos;t send that.</span>}
          </div>
        )}
        {n.type === "friend_request" && !n.pendingFriendshipId && (
          <p className="mt-1 text-sm text-[var(--muted)]">Handled</p>
        )}
      </div>
      {!n.read && (
        <button
          disabled={busy}
          onClick={() => run(() => markNotificationRead(n.id))}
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
