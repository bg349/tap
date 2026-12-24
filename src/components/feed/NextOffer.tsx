"use client";

import Link from "next/link";
import { useState } from "react";
import { card } from "@/components/ui";
import { dismissOffer } from "@/lib/offers/actions";
import type { OfferKind } from "@/lib/offers/dismissed";

const COPY: Record<OfferKind, { title: string; body: string; href: string; cta: string; emoji: string }> = {
  push: {
    emoji: "🔔",
    title: "Want a nudge when your friends react?",
    body: "You have a friend on Tap now. Turn on notifications and we'll tell you when someone reacts, comments or joins from your link. Nothing else, and you can switch it off any time.",
    href: "/notifications#settings",
    cta: "Turn on",
  },
  circle: {
    emoji: "👯",
    title: "Got a group? Make it a circle",
    body: "A circle is a small feed and leaderboard for just your people, like roommates or your chess club. Only you can see it, and one link can bring them all in.",
    href: "/groups",
    cta: "Make a circle",
  },
};

/** One gentle suggestion at a time, shown once. Either button remembers it was seen. */
export function NextOffer({ kind }: { kind: OfferKind }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  const c = COPY[kind];
  const done = () => { void dismissOffer(kind); };
  return (
    <section className={`${card} !p-5`} aria-label={c.title}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[var(--surface-2)] text-xl">{c.emoji}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-extrabold tracking-tight">{c.title}</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{c.body}</p>
          <div className="mt-3 flex items-center gap-3">
            <Link href={c.href} onClick={done} className="inline-flex h-10 items-center rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-ink)]">{c.cta}</Link>
            <button type="button" onClick={() => { done(); setGone(true); }} className="hit text-sm font-medium text-[var(--muted)] underline-offset-4 hover:underline">Not now</button>
          </div>
        </div>
      </div>
    </section>
  );
}
