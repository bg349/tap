import Link from "next/link";
import { card } from "@/components/ui";

/** Shown for a username that does not exist, and, identically, for someone who is blocked either way, so a block never shows. */
export function NoSuchPerson({ handle, signedIn }: { handle: string; signedIn: boolean }) {
  const safe = handle.replace(/[^A-Za-z0-9_]/g, "").slice(0, 24);
  return (
    <div className={`${card} mt-10 text-center`}>
      <div className="text-3xl" aria-hidden>🔍</div>
      <h1 className="mt-2 text-xl font-semibold">No one goes by @{safe || "that"}</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">The link may have a typo, or they changed their username. {signedIn ? "Try searching for them." : "You can still join Tap and find your friends."}</p>
      <Link href={signedIn ? `/friends${safe ? `?q=${safe}` : ""}` : "/signup"} className="mt-4 inline-flex h-11 items-center rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-ink)]">
        {signedIn ? "Search for friends" : "Join Tap"}
      </Link>
    </div>
  );
}
