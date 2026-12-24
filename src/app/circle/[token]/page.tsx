import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/home/Avatar";
import { Logo } from "@/components/Logo";
import { CircleCookie } from "@/components/social/CircleCookie";
import { card } from "@/components/ui";
import { joinCircle } from "@/lib/social/group-actions";
import { circlePreview } from "@/lib/social/circle-invites";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Join a circle · Tap", robots: { index: false, follow: false } };

export default function CirclePage(props: PageProps<"/circle/[token]">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-8 sm:py-14">
      <Logo />
      <Suspense fallback={<div className={`${card} mt-14 h-72 animate-pulse`} />}>
        <Content params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

const RESULT: Record<string, string> = {
  joined: "You're in. You and the owner are friends and you're now in the circle.",
  requested: "Request sent. You'll be added to the circle when they accept your friend request.",
  member: "You're already in this circle.",
  full: "This circle is full right now.",
  blocked: "This invite isn't available.",
  self: "This is your own circle.",
  invalid: "This invite link has expired or was turned off.",
};

async function Content({ params, searchParams }: { params: PageProps<"/circle/[token]">["params"]; searchParams: PageProps<"/circle/[token]">["searchParams"] }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const user = await getUser();
  const who = await circlePreview(await createClient(), token);
  const result = typeof sp.r === "string" ? sp.r : null;

  if (!who && !result) {
    return (
      <div className={`${card} mt-14 text-center`}>
        <h1 className="font-display text-2xl font-bold">Invite not available</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">This circle link has expired or was turned off. Ask the person who sent it for a new one.</p>
        <Link href="/" className="mt-5 inline-block text-sm font-medium underline underline-offset-4">Go to Tap</Link>
      </div>
    );
  }
  if (result) {
    return (
      <div className={`${card} mt-14 text-center`}>
        <CircleCookie clear />
        <p className="font-display text-xl font-bold">{RESULT[result] ?? RESULT.invalid}</p>
        <Link href="/" className="mt-5 inline-block h-12 rounded-full bg-[var(--brand)] px-8 text-base leading-[3rem] font-semibold text-[var(--brand-ink)]">Open Tap</Link>
      </div>
    );
  }
  if (!who) notFound();

  const first = who.ownerName.split(" ")[0];
  return (
    <div className={`${card} mt-14 text-center`}>
      {user ? <CircleCookie clear /> : <CircleCookie token={token} />}
      <div className="flex justify-center"><Avatar name={who.ownerName} src={who.ownerAvatar} className="size-24 text-3xl" /></div>
      <h1 className="mt-5 text-3xl leading-tight font-semibold tracking-tight">{who.ownerName} invited you to &ldquo;{who.circleName}&rdquo;</h1>
      <p className="mt-1 text-[var(--muted)]">@{who.ownerHandle}</p>
      <p className="mx-auto mt-4 max-w-xs text-sm text-[var(--muted)]">
        A circle is a small group of friends {first} follows together. Joining sends {first} a friend request, and you&apos;re added once they accept. Your activity is only shared with friends, and only what you choose.
      </p>
      {user ? (
        <form action={joinCircle.bind(null, token)}>
          <button type="submit" className="mt-6 block h-12 w-full rounded-full bg-[var(--brand)] text-base font-semibold text-[var(--brand-ink)] shadow-[var(--shadow)]">Join {who.circleName}</button>
        </form>
      ) : (
        <>
          <Link href="/signup" className="mt-6 block h-12 rounded-full bg-[var(--brand)] text-base leading-[3rem] font-semibold text-[var(--brand-ink)] shadow-[var(--shadow)]">Join {first} on Tap</Link>
          <Link href="/login" className="mt-3 block text-sm text-[var(--muted)] underline-offset-4 hover:underline">I already have an account</Link>
        </>
      )}
    </div>
  );
}
