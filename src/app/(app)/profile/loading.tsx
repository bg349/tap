import { card } from "@/components/ui";

/** Instant skeleton shaped like the page, so nothing jumps when it streams in. */
export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:py-14" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-44 animate-pulse rounded-lg bg-[var(--surface-2)]" />
      <div className="mt-6 flex flex-col gap-4">
        <div className={`${card} h-56 animate-pulse`} />
        <div className={`${card} h-24 animate-pulse`} />
        <div className={`${card} h-24 animate-pulse`} />
      </div>
    </main>
  );
}
