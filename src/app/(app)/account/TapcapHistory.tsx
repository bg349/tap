"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setTapcapDays } from "@/lib/social/actions";

const OPTIONS: { value: number | null; label: string }[] = [
  { value: 1, label: "Today only" },
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: null, label: "All time" },
];

/** Privacy: how far back friends can browse your TapCap archive. You always see all of it. */
export function TapcapHistory({ days }: { days: number | null }) {
  const [, start] = useTransition();
  const [value, setValue] = useOptimistic(days);
  const [failed, setFailed] = useState(false);
  return (
    <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5">
      <div className="font-semibold">TapCap history</div>
      <p className="mt-1 text-sm text-[var(--muted)]">
        How far back friends can replay your TapCaps. You always see your full archive.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="TapCap history">
        {OPTIONS.map((o) => (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => start(async () => { setFailed(false); setValue(o.value); const r = await setTapcapDays(o.value); if (!r.ok) setFailed(true); })}
            className={`h-10 rounded-xl border px-4 text-sm font-medium transition-colors ${value === o.value ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]" : "border-[var(--border)]"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {failed && <p role="alert" className="mt-3 text-sm text-[var(--brand-text)]">That didn&apos;t save, so friends can still replay all of your TapCaps. This setting isn&apos;t switched on for the app yet; please try again later.</p>}
    </section>
  );
}
