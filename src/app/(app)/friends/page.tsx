import { SHELVED_IN } from "@/lib/providers/shelved";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/feed/Avatar";
import { FriendButton } from "@/components/feed/FriendButton";
import { PageHead, Logo } from "@/components/Logo";
import { SafetyMenu } from "@/components/social/SafetyMenu";
import { EmptyArt } from "@/components/EmptyArt";
import { card, input } from "@/components/ui";
import { PeopleYouMayKnow } from "@/components/social/PeopleYouMayKnow";
import { removeFriendship } from "@/lib/social/actions";
import { cleanSearch, rankPeople } from "@/lib/social/search-query";
import { loadFriendships, searchPeople, type Person, type Relation } from "@/lib/social/queries";
import { LookupNote } from "@/components/LookupNote";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Friends · Tap" };

export default function FriendsPage(props: PageProps<"/friends">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
      </header>
      <PageHead icon="friends" title="Friends" sub="Find people by username. Once they accept, you see what each other share." />
      <Suspense fallback={<div className={`${card} mt-6 h-40 animate-pulse`} />}>
        <Friends searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

function PersonRow({ person, children }: { person: Person; children?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 [&>:not(a)]:shrink-0">
      <Link href={`/u/${person.handle}`} className="flex min-w-[9rem] flex-1 items-center gap-3">
        <Avatar name={person.displayName} src={person.avatarUrl} />
        <span className="min-w-0 leading-tight">
          <span className="block truncate font-semibold">{person.displayName}</span>
          <span className="block truncate text-sm text-[var(--muted)]">@{person.handle}</span>
        </span>
      </Link>
      {children}
    </li>
  );
}

const sectionTitle = "eyebrow mt-8";

async function Friends({ searchParams }: { searchParams: PageProps<"/friends">["searchParams"] }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const { q: rawQ } = await searchParams;
  const typed = typeof rawQ === "string" ? rawQ : "";
  // "@nova" or a pasted invite/profile link finds the person; the box keeps what was typed.
  const q = cleanSearch(typed);

  const supabase = await createClient();
  const [{ friends, incoming, outgoing, failed: friendsFailed }, found, { data: mine }] = await Promise.all([
    loadFriendships(supabase, user.id),
    searchPeople(supabase, user.id, q),
    supabase.from("profiles").select("handle").eq("id", user.id).maybeSingle(),
  ]);
  const results = rankPeople(found, q).filter((p) => p.id !== user.id);
  const isMe = q.length >= 2 && (mine?.handle ?? "").toLowerCase() === q.toLowerCase();

  // Recently active first: newest visible item per friend (database rules decide what is visible), then the rest A to Z.
  const friendIds = friends.map((f) => f.person.id);
  const [{ data: latest }, { data: myMutes }] = await Promise.all([
    // One newest-item lookup per friend (up to 60), so a very chatty friend can't push everyone else out of a shared row limit.
    Promise.all(
      friendIds.slice(0, 60).map(async (id) =>
        (await supabase.from("items").select("user_id,occurred_at").not("source", "in", SHELVED_IN).eq("user_id", id).order("occurred_at", { ascending: false }).limit(1)).data ?? [],
      ),
    ).then((lists) => ({ data: lists.flat() as { user_id: string; occurred_at: string }[] })),
    supabase.from("mutes").select("muted").eq("muter", user.id),
  ]);
  const lastSeen = new Map<string, string>();
  for (const r of latest ?? []) if (!lastSeen.has(r.user_id)) lastSeen.set(r.user_id, r.occurred_at);
  const mutedIds = new Set((myMutes ?? []).map((m) => m.muted as string));
  const ordered = [...friends].sort((x, y) => {
    const a = lastSeen.get(x.person.id), b = lastSeen.get(y.person.id);
    if (a && b) return a < b ? 1 : -1;
    if (a) return -1;
    if (b) return 1;
    return x.person.displayName.localeCompare(y.person.displayName);
  });

  const relationOf = (id: string): Relation => {
    const f = friends.find((x) => x.person.id === id);
    if (f) return { state: "friends", friendshipId: f.friendshipId };
    const i = incoming.find((x) => x.person.id === id);
    if (i) return { state: "received", friendshipId: i.friendshipId };
    const o = outgoing.find((x) => x.person.id === id);
    if (o) return { state: "sent", friendshipId: o.friendshipId };
    return { state: "none" };
  };

  return (
    <>
      <form action="/friends" className="mt-6 flex gap-2">
        <input
          name="q"
          defaultValue={typed}
          type="search"
          autoComplete="off"
          autoCapitalize="none"
          aria-label="Find people by username or name"
          placeholder="Username or name"
          enterKeyHint="search"
          className={`${input} flex-1`}
        />
        <button className="h-12 rounded-xl bg-[var(--brand)] px-5 font-semibold text-[var(--brand-ink)]">Search</button>
      </form>

      <Link
        href="/invite"
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] font-semibold text-[var(--brand-ink)]"
      >
        <span aria-hidden>✉️</span> Invite friends
      </Link>

      {typed.trim().length === 1 && <p className="mt-2 text-sm text-[var(--muted)]">Type at least two letters.</p>}
      {q.length >= 2 && (
        <section>
          <h2 className={sectionTitle}>Results</h2>
          {isMe && results.length === 0 ? (
            <p className="mt-3 text-[var(--muted)]">That&apos;s you. <Link href="/invite" className="font-medium text-[var(--fg)] underline underline-offset-4">Share your invite link</Link> to bring friends in.</p>
          ) : results.length === 0 ? (
            <div className="mt-3 text-[var(--muted)]">
              <p>No one goes by “{q}”. Check the spelling, or try a name instead of a username.</p>
              <p className="mt-2">Not on Tap yet? <Link href="/invite" className="font-medium text-[var(--fg)] underline underline-offset-4">Send them your invite link</Link>, and they&apos;ll ask to be your friend as soon as they join.</p>
            </div>
          ) : (
            <ul className="mt-1 divide-y divide-[var(--border)]">
              {results.map((p) => (
                <PersonRow key={p.id} person={p}>
                  <FriendButton relation={relationOf(p.id)} userId={p.id} name={p.displayName} />
                </PersonRow>
              ))}
            </ul>
          )}
        </section>
      )}

      {incoming.length > 0 && (
        <section>
          <h2 className={sectionTitle}>Requests · {incoming.length}</h2>
          <ul className="mt-1 divide-y divide-[var(--border)]">
            {incoming.map(({ friendshipId, person }) => (
              <PersonRow key={friendshipId} person={person}>
                <FriendButton relation={{ state: "received", friendshipId }} userId={person.id} name={person.displayName} />
              </PersonRow>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className={sectionTitle}>Your friends{friendsFailed ? "" : ` · ${friends.length}`}</h2>
        {friendsFailed ? (
          <LookupNote what="your friends" className="mt-3" />
        ) : friends.length === 0 ? (
          <div className={`${card} mt-3 text-center`}>
            <EmptyArt glyph="👋" />
            <p className="mt-2 font-display text-lg font-bold">No friends yet</p>
            <p className="mt-1 text-sm text-[var(--muted)]">Search for a friend&apos;s username above to send a request. Once they accept, you&apos;ll see each other&apos;s activity.</p>
            <Link href="/invite" className="mt-4 inline-flex h-11 items-center justify-center rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-ink)]">
              Invite friends
            </Link>
          </div>
        ) : (
          <ul className="mt-1 divide-y divide-[var(--border)]">
            {ordered.map(({ friendshipId, person }) => (
              <PersonRow key={friendshipId} person={person}>
                <details className="relative">
                  <summary aria-label={`More for ${person.displayName}`} className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full text-lg text-[var(--muted)] hover:bg-[var(--surface-2)] [&::-webkit-details-marker]:hidden">⋯</summary>
                  <div className="absolute right-0 z-10 mt-1 flex w-64 max-w-[calc(100vw-2rem)] flex-wrap items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-[var(--shadow)]">
                    <SafetyMenu userId={person.id} name={person.displayName} muted={mutedIds.has(person.id)} />
                    <form action={removeFriendship.bind(null, friendshipId)}>
                      <button className="h-7 rounded-full px-2 text-xs text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]" title="Unfriend. They won't be told.">Remove</button>
                    </form>
                  </div>
                </details>
              </PersonRow>
            ))}
          </ul>
        )}
      </section>

      <Suspense fallback={null}>
        <PeopleYouMayKnow />
      </Suspense>

      {outgoing.length > 0 && (
        <section>
          <h2 className={sectionTitle}>Sent requests</h2>
          <ul className="mt-1 divide-y divide-[var(--border)]">
            {outgoing.map(({ friendshipId, person }) => (
              <PersonRow key={friendshipId} person={person}>
                <FriendButton relation={{ state: "sent", friendshipId }} userId={person.id} name={person.displayName} />
              </PersonRow>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
