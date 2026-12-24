import Link from "next/link";
import { card } from "@/components/ui";

export interface SetupState {
  /** Names of services that are verified. */
  verified: string[];
  /** A service whose code was issued but not yet confirmed. */
  pending: string | null;
  /** Links started and never finished, for the one-time "Finish linking" reminder. */
  unfinished?: { source: string; name: string; expired: boolean }[];
  /** The pending code has already timed out. */
  pendingExpired?: boolean;
  friends: number;
  pushOn: boolean;
}

/** Two-step "get started" card for new accounts. Hidden once an app is verified and a friend is added. */
export function GetStarted({ s }: { s: SetupState }) {
  const hasApp = s.verified.length > 0;
  const hasFriend = s.friends > 0;
  if (hasApp && hasFriend) return null;
  const steps = [
    {
      done: hasApp,
      title: hasApp ? `${s.verified[0]} is linked` : s.pending ? `Finish verifying ${s.pending}` : "Link your first app",
      hint: hasApp ? "Your activity shows up here as it happens." : s.pending ? (s.pendingExpired ? "Your code timed out. Get a fresh one, it takes about a minute." : "Paste your code into your profile. Tap notices by itself.") : "Chess.com, Lichess, Letterboxd, Duolingo and more. About a minute.",
      href: s.pending ? `/account?find=${encodeURIComponent(s.pending)}` : "/account",
      cta: s.pending ? "Finish" : "Link",
    },
    {
      done: hasFriend,
      title: hasFriend ? "You have a friend on Tap" : "Invite a friend",
      hint: hasFriend ? "" : "Tap is only fun with people in it. Send your invite link.",
      href: "/invite",
      cta: "Invite",
    },
  ];
  const left = steps.filter((x) => !x.done).length;
  return (
    <section className={`${card} !p-5`} aria-label="Get started">
      <h2 className="font-display text-xl font-extrabold tracking-tight">Get started</h2>
      <p className="mt-0.5 text-xs text-[var(--muted)]">{left} step{left === 1 ? "" : "s"} to go</p>
      <ol className="mt-3 flex flex-col gap-2">
        {steps.map((x) => (
          <li key={x.title} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
            <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${x.done ? "bg-[var(--brand)] text-[var(--brand-ink)]" : "border border-[var(--border)] text-transparent"}`}>✓</span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold ${x.done ? "text-[var(--muted)]" : ""}`}>{x.title}</p>
              {x.hint && <p className="text-xs text-[var(--muted)]">{x.hint}</p>}
            </div>
            {!x.done && (
              <Link href={x.href} className="inline-flex h-9 shrink-0 items-center rounded-full bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-ink)]">{x.cta}</Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
