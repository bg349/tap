"use client";

import { useState, useTransition } from "react";
import { joinIn } from "@/lib/social/actions";

/** "Join in" on a friend's live activity. Pings them; one tap, with a short cooldown enforced by the database. */
export function JoinInButton({ friendId, source, name, tone = "brand" }: { friendId: string; source: string; name: string; tone?: "brand" | "soft" }) {
  const [state, setState] = useState<"idle" | "sent" | "slow" | "gone">("idle");
  const [busy, start] = useTransition();
  const label = state === "sent" ? "Sent ✓" : state === "slow" ? "Just asked" : state === "gone" ? "Ended" : "Join in";
  const styles = tone === "brand"
    ? "bg-[var(--brand)] text-[var(--brand-ink)]"
    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface-2)]";
  return (
    <button
      type="button"
      disabled={busy || state !== "idle"}
      aria-label={`Ask ${name} to join in`}
      title={state === "idle" ? `Let ${name} know you want to join` : undefined}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        start(async () => {
          const r = await joinIn(friendId, source);
          setState(r === "sent" ? "sent" : r === "slow" ? "slow" : "gone");
        });
      }}
      className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition disabled:opacity-80 ${styles} ${state === "sent" ? "!bg-transparent !text-[var(--brand-text)] ring-1 ring-[var(--brand)]" : ""}`}
    >
      {busy ? "…" : label}
    </button>
  );
}
