"use client";

import Link from "next/link";
import { useState } from "react";
import { card } from "@/components/ui";
import { dismissOffer } from "@/lib/offers/actions";

/** One calm reminder for a link that was started and never finished. Inside the app only: no push, no email. "Not now" hides it on this device for good. */
export function FinishLink({ source, name, expired }: { source: string; name: string; expired: boolean }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <section className={`${card} !p-5`} aria-label={`Finish linking ${name}`} data-testid="finish-link">
      <h2 className="font-display text-lg font-extrabold tracking-tight">Finish linking {name}?</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {expired
          ? `Your ${name} code timed out, so your friends can't see it yet. Get a fresh one; it takes about a minute.`
          : `One more step and your friends can see your ${name}. Paste your code into your ${name} profile and Tap does the rest.`}
      </p>
      <div className="mt-3 flex items-center gap-3">
        <Link href={`/account?find=${encodeURIComponent(name)}`} className="inline-flex h-10 items-center rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-ink)]">Finish</Link>
        <button type="button" onClick={() => { void dismissOffer(`finish-${source}`); setGone(true); }} className="hit text-sm font-medium text-[var(--muted)] underline-offset-4 hover:underline">Not now</button>
      </div>
    </section>
  );
}
