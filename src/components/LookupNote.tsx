"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** A quiet in-place note for a part of a page that could not load. The rest of the page stays; Try again re-reads just this. */
export function LookupNote({ what, className = "" }: { what: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="status" className={`flex items-center justify-between gap-3 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-sm ${className}`}>
      <span className="text-[var(--muted)]">Couldn&apos;t load {what} just now.</span>
      <button type="button" disabled={pending} onClick={() => start(() => router.refresh())} className="hit shrink-0 font-semibold underline underline-offset-4 disabled:opacity-50">
        {pending ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}
