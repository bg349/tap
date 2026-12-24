"use client";

import { useOptimistic, useTransition } from "react";
import { setAudience } from "@/lib/social/actions";
import { SaveNote, useSaveNote } from "@/components/privacy/SaveNote";

type Audience = "only-me" | "friends";
const OPTIONS: { value: Audience; label: string; hint: string }[] = [
  { value: "only-me", label: "Only me", hint: "Private. Only you can see this app's activity: no friend, feed, profile, TapCap, leaderboard or notification shows it." },
  { value: "friends", label: "Friends", hint: "Your accepted friends can see this app's activity: feed, profile, stats, TapCap and leaderboard." },
];

export function AudienceToggle({ source, current }: { source: string; current: Audience }) {
  const [, start] = useTransition();
  const [value, setValue] = useOptimistic(current);
  const { note, run } = useSaveNote();
  return (
    <div className="mt-3">
      <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1" role="radiogroup" aria-label="Audience">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => start(async () => {
              setValue(o.value);
              await run(() => setAudience(source, o.value), o.value === "only-me" ? "Saved. Friends can no longer see this app." : "Saved. Your accepted friends can now see this app.");
            })}
            className={`h-9 rounded-full px-4 text-sm font-medium transition-colors ${
              value === o.value ? "bg-[var(--brand)] text-[var(--brand-ink)]" : "text-[var(--muted)]"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-[var(--muted)]">{OPTIONS.find((o) => o.value === value)?.hint}</p>
      <SaveNote note={note} className="mt-1" />
    </div>
  );
}
