"use client";

import Link from "next/link";
import { card } from "@/components/ui";

/** A page failed to load: keep the nav in place and offer a retry, instead of a blank app. */
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-14">
      <div className={`${card} flex flex-col items-center gap-3 p-8 text-center`} role="alert">
        <div className="text-4xl" aria-hidden>🔌</div>
        <h1 className="text-lg font-semibold">That page tripped</h1>
        <p className="max-w-xs text-sm text-[var(--muted)]">Probably a hiccup on our side. Your data is safe. Give it another go.</p>
        <div className="mt-2 flex gap-3">
          <button onClick={reset} className="h-11 rounded-full bg-[var(--brand)] px-6 font-semibold text-[var(--brand-ink)]">Try again</button>
          <Link href="/" className="inline-flex h-11 items-center rounded-full border border-[var(--border)] px-6 font-medium">Home</Link>
        </div>
      </div>
    </main>
  );
}
