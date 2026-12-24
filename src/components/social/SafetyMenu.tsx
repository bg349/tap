"use client";

import { useState, useTransition } from "react";
import { blockUser, muteUser, unmuteUser } from "@/lib/social/actions";
import { SaveNote, useSaveNote } from "@/components/privacy/SaveNote";

const link =
  "h-7 shrink-0 rounded-full px-2 text-xs text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--fg)]";

/** Mute / Block for someone's profile. Block asks first; mute is instant and silent. */
export function SafetyMenu({ userId, name, muted }: { userId: string; name: string; muted: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const { note, run } = useSaveNote();

  if (confirm) {
    return (
      <span className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs">
        <span>Block {name}? You&apos;ll both disappear from each other, and any friendship ends.</span>
        <button
          disabled={pending}
          onClick={() => start(async () => { await run(() => blockUser(userId), "Blocked."); })}
          className="h-7 rounded-full bg-[var(--brand)] px-3 font-semibold text-[var(--brand-ink)] disabled:opacity-60"
        >
          Block
        </button>
        <button onClick={() => setConfirm(false)} className={link}>Cancel</button>
        <SaveNote note={note} className="basis-full !text-xs" />
      </span>
    );
  }
  return (
    <>
      <button
        disabled={pending}
        onClick={() => start(async () => { await run(() => (muted ? unmuteUser(userId) : muteUser(userId)), muted ? `Unmuted. You will see ${name} again.` : `Muted. ${name} is hidden from your feed and is not told.`); })}
        className={link}
        title={muted ? "Show their activity again" : "Hide their activity. They won't be told."}
      >
        {muted ? "Unmute" : "Mute"}
      </button>
      <button onClick={() => setConfirm(true)} className={link}>Block</button>
      <SaveNote note={note} className="basis-full !text-xs" />
    </>
  );
}
