"use client";

import { useOptimistic, useState, useTransition } from "react";
import { acceptFriend, removeFriend, requestFriend, type FriendResult } from "@/lib/social/actions";
import type { Relation } from "@/lib/social/queries";

const primary =
  "h-10 rounded-full bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-ink)] transition-opacity hover:opacity-90 disabled:opacity-60";
const quiet =
  "h-10 rounded-full border border-[var(--border)] px-4 text-sm font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] disabled:opacity-60";

/**
 * One button for every relationship. It answers at once (Requested, Friends) and then confirms with the server;
 * if the server says no, it goes back and says so. Unfriending asks first, since one stray tap should not end a friendship.
 */
export function FriendButton({ relation, userId, name }: { relation: Relation; userId: string; name?: string }) {
  const [rel, setRel] = useOptimistic<Relation, Relation>(relation, (_, next) => next);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState(false);

  function run(next: Relation, act: () => Promise<FriendResult>) {
    setError(false);
    setConfirm(false);
    start(async () => {
      setRel(next);
      let ok = false;
      try { ok = (await act()).ok; } catch { ok = false; }
      if (!ok) setError(true);
    });
  }

  const who = name ?? "this person";
  let body: React.ReactNode = null;
  switch (rel.state) {
    case "self":
      return null;
    case "none":
      body = (
        <button type="button" disabled={pending} className={primary} onClick={() => run({ state: "sent", friendshipId: "" }, () => requestFriend(userId))}>
          Add friend
        </button>
      );
      break;
    case "sent":
      body = (
        <button type="button" disabled={pending || !rel.friendshipId} className={quiet} aria-label={`Requested. Cancel your request to ${who}`} onClick={() => run({ state: "none" }, () => removeFriend(rel.friendshipId))}>
          Requested · Undo
        </button>
      );
      break;
    case "received":
      body = (
        <div className="flex gap-2">
          <button type="button" disabled={pending} className={primary} onClick={() => run({ state: "friends", friendshipId: rel.friendshipId }, () => acceptFriend(rel.friendshipId))}>Accept</button>
          <button type="button" disabled={pending} className={quiet} onClick={() => run({ state: "none" }, () => removeFriend(rel.friendshipId))}>Decline</button>
        </div>
      );
      break;
    case "friends":
      body = confirm ? (
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <span>Remove {who}?</span>
          <button type="button" disabled={pending} className={quiet} onClick={() => run({ state: "none" }, () => removeFriend(rel.friendshipId))}>Remove</button>
          <button type="button" className={primary} onClick={() => setConfirm(false)}>Keep</button>
        </span>
      ) : (
        <button type="button" disabled={pending} className={quiet} aria-label={`Friends with ${who}. Remove?`} onClick={() => setConfirm(true)}>
          Friends ✓
        </button>
      );
      break;
  }
  return (
    <div className="shrink-0">
      {body}
      {error && (
        <p role="alert" className="mt-1 max-w-[16rem] text-xs text-[var(--muted)]">
          That didn&apos;t go through, so nothing changed. Try again.
        </p>
      )}
    </div>
  );
}
