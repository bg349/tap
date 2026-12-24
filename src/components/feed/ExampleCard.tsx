import { Avatar } from "./Avatar";
import { ProviderIcon } from "@/components/ProviderIcon";

/**
 * A clearly labelled sample of what a friend's entry looks like. It is not a real person and
 * never uses a real name; Home shows it only while you have no friends and no feed items.
 */
export function ExampleCard() {
  return (
    <article aria-label="Example entry" className="relative overflow-hidden rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-4 opacity-95 sm:p-5">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: "linear-gradient(90deg, #7fa650, color-mix(in srgb, #7fa650 20%, transparent))" }} />
      <p className="mb-3 inline-flex rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[var(--muted)] uppercase">Example · not a real person</p>
      <header className="flex items-center gap-3">
        <Avatar name="A Friend" src={null} size={44} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[15px]"><span className="font-semibold">Your friend</span> <span className="text-[var(--muted)]">won a game</span></p>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
            <ProviderIcon source="chesscom" className="size-5" />Chess.com · 2 min ago
          </div>
        </div>
      </header>
      <div className="mt-3 rounded-2xl bg-[var(--surface-2)] p-4">
        <p className="font-semibold">Won in 31 moves</p>
        <p className="text-sm text-[var(--muted)]">Rapid · 10 minutes</p>
      </div>
      <p className="mt-3 text-xs text-[var(--muted)]">Real entries look like this, and you can react or comment on each one.</p>
    </article>
  );
}
