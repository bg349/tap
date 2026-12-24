import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHead, Logo } from "@/components/Logo";
import { card, input } from "@/components/ui";
import { createGroup } from "@/lib/social/group-actions";
import { loadGroups } from "@/lib/social/groups";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Circles · Tap" };

export default function GroupsPage() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/friends" className="hit text-sm font-medium underline-offset-4 hover:underline">Friends</Link>
      </header>
      <PageHead icon="friends" title="Circles" sub="Small groups of friends with their own feed and leaderboard. Only you can see them." />
      <Suspense fallback={<div className={`${card} mt-6 h-40 animate-pulse`} />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const user = await getUser();
  if (!user) redirect("/login");
  const groups = await loadGroups(await createClient(), user.id);
  return (
    <>
      <form action={createGroup} className="mt-6 flex gap-2">
        <input name="name" required maxLength={30} autoComplete="off" placeholder="New circle, e.g. Roommates" aria-label="Circle name" className={input} />
        <button type="submit" className="h-12 shrink-0 rounded-xl bg-[var(--brand)] px-5 font-semibold text-[var(--brand-ink)]">Create</button>
      </form>
      {groups.length === 0 ? (
        <p className={`${card} mt-4 text-center text-sm text-[var(--muted)]`}>No circles yet. Make one, then pick which friends are in it.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/groups/${g.id}`} className={`${card} flex items-center justify-between !py-4 transition-colors hover:border-[var(--fg)]`}>
                <span className="font-display text-lg font-bold">{g.name}</span>
                <span className="text-sm text-[var(--muted)]">{g.memberIds.length} {g.memberIds.length === 1 ? "friend" : "friends"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
