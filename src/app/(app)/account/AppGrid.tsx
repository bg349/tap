"use client";

import { useMemo, useState, type ReactNode } from "react";

export interface AppItem { id: string; name: string; category: string; node: ReactNode }

const ORDER = ["Music", "Gaming", "Chess & board", "Film & TV", "Social", "Dev", "Learning", "Streaming", "Fitness"];

/** Search + category filter + responsive grid (1 col phone, 2 tablet, 3 desktop) of app cards. */
export function AppGrid({ items, initialQuery = "" }: { items: AppItem[]; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const [cat, setCat] = useState("All");
  const cats = useMemo(() => {
    const present = new Set(items.map((i) => i.category));
    return ORDER.filter((c) => present.has(c)).concat([...present].filter((c) => !ORDER.includes(c)));
  }, [items]);
  const needle = q.trim().toLowerCase();
  const shown = items.filter(
    (i) => (cat === "All" || i.category === cat) && (!needle || i.name.toLowerCase().includes(needle) || i.category.toLowerCase().includes(needle)),
  );
  const groups = cats.map((c) => [c, shown.filter((i) => i.category === c)] as const).filter(([, l]) => l.length);

  return (
    <div className="mt-8">
      <div className="relative">
        <svg aria-hidden width="18" height="18" viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--muted)]">
          <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="m14 14 4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search apps"
          aria-label="Search apps"
          autoComplete="off"
          className="h-12 w-full rounded-full border border-[var(--border)] bg-[var(--surface-2)] pr-4 pl-11 text-base outline-none focus:border-[var(--brand)]"
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Categories">
        {["All", ...cats].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={`h-9 rounded-full border px-4 text-sm font-medium transition-colors ${
              cat === c ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]" : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {groups.length === 0 && <p className="mt-8 text-center text-[var(--muted)]">No apps match “{q}”.</p>}
      {groups.map(([c, list]) => (
        <section key={c} className="mt-8">
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-[var(--muted)] uppercase">{c}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(13rem,calc((100%_-_2rem)/3))),1fr))] items-start gap-4">
            {list.map((i) => <div key={i.id} className="h-full min-w-0">{i.node}</div>)}
          </div>
        </section>
      ))}
    </div>
  );
}
