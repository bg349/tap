"use client";

import { useState, useTransition } from "react";
import { deleteMyItem } from "@/lib/social/actions";

/** Small "remove" control on my own posts. Two taps (confirm) so nothing vanishes by accident. */
export function DeleteItemButton({ itemId, label = "Delete this tap" }: { itemId: string; label?: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  if (confirm) {
    return (
      <span className="flex shrink-0 items-center gap-1 text-xs">
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => { setFailed(false); let ok = false; try { ok = (await deleteMyItem(itemId)).ok; } catch {} if (!ok) setFailed(true); })}
          className="rounded-full bg-[var(--brand)] px-2.5 py-1 font-semibold text-[var(--brand-ink)] disabled:opacity-60"
        >
          {pending ? "Removing…" : "Remove"}
        </button>
        <button type="button" onClick={() => setConfirm(false)} className="rounded-full px-2 py-1 text-[var(--muted)] hover:bg-[var(--surface-2)]">
          Keep
        </button>
        {failed && <span role="alert" className="text-[var(--loss)]">Not removed. Try again.</span>}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setConfirm(true)}
      className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" />
      </svg>
    </button>
  );
}
