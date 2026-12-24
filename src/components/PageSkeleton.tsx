import { card } from "@/components/ui";

/**
 * Instant placeholder shaped like a Tap page (right-hand link row, icon tile + title, a line of intro, then cards),
 * so nothing jumps when the page streams in. `avatar` swaps the tile for a round photo, as on profiles.
 */
export function PageSkeleton({ width = "max-w-xl", cards, avatar = false }: { width?: string; cards: number[]; avatar?: boolean }) {
  const bar = "animate-pulse bg-[var(--border)]";
  return (
    <main id="main" className={`mx-auto flex w-full ${width} flex-1 flex-col px-4 py-8 sm:py-14`} aria-busy="true" aria-label="Loading">
      <div className="flex h-9 justify-end"><div className={`${bar} mt-2 h-4 w-20 rounded-full`} /></div>
      <div className="mt-6 flex items-center gap-3.5">
        <div className={`${bar} ${avatar ? "size-16 rounded-full" : "size-[2.9rem] rounded-2xl"} shrink-0`} />
        <div className="flex flex-col gap-2">
          <div className={`${bar} h-7 w-44 rounded-lg`} />
          {avatar && <div className={`${bar} h-4 w-24 rounded-full`} />}
        </div>
      </div>
      {!avatar && <div className={`${bar} mt-3 h-4 w-64 max-w-full rounded-full`} />}
      <div className="mt-8 flex flex-col gap-4">
        {cards.map((h, i) => <div key={i} className={`${card} animate-pulse`} style={{ height: `${h}rem` }} />)}
      </div>
    </main>
  );
}
