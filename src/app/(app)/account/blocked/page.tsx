import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/feed/Avatar";
import { Logo, PageHead } from "@/components/Logo";
import { card } from "@/components/ui";
import { unblockUser, unmuteUser } from "@/lib/social/actions";
import { loadBlockedMuted, type Person } from "@/lib/social/queries";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Blocked & muted · Tap" };

export default function BlockedPage() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/account" className="hit text-sm font-medium underline-offset-4 hover:underline">Your account</Link>
      </header>
      <PageHead icon="friends" title="Blocked & muted" sub="Mute hides someone's activity from you, silently. Block removes you from each other entirely." />
      <Suspense fallback={<div className={`${card} mt-6 h-32 animate-pulse`} />}>
        <Lists />
      </Suspense>
    </main>
  );
}

function List({ title, people, action, label, empty }: {
  title: string; people: Person[]; action: (id: string) => Promise<void>; label: string; empty: string;
}) {
  return (
    <section>
      <h2 className="eyebrow mt-8">{title} · {people.length}</h2>
      {people.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--muted)]">{empty}</p>
      ) : (
        <ul className="mt-1 divide-y divide-[var(--border)]">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <Avatar name={p.displayName} src={p.avatarUrl} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-semibold">{p.displayName}</span>
                <span className="block truncate text-sm text-[var(--muted)]">@{p.handle}</span>
              </span>
              <form action={action.bind(null, p.id)}>
                <button className="h-10 rounded-full border border-[var(--border)] px-4 text-sm font-medium text-[var(--muted)] hover:bg-[var(--surface-2)]">{label}</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function unmute(id: string) {
  "use server";
  await unmuteUser(id);
}
async function unblock(id: string) {
  "use server";
  await unblockUser(id);
}

async function Lists() {
  const user = await getUser();
  if (!user) redirect("/login");
  const { blocked, muted } = await loadBlockedMuted(await createClient(), user.id);
  return (
    <>
      <List title="Muted" people={muted} action={unmute} label="Unmute" empty="No one muted. Mute someone from their profile." />
      <List title="Blocked" people={blocked} action={unblock} label="Unblock" empty="No one blocked." />
    </>
  );
}
