import { after } from "next/server";
import { currentTime } from "@/lib/feed/time";
import Link from "next/link";
import { EmptyArt } from "@/components/EmptyArt";
import { card } from "@/components/ui";
import { loadPostsPage } from "@/lib/feed/queries";
import { syncFeed } from "@/lib/feed/sync";
import { loadFriendships } from "@/lib/social/queries";
import { createClient, createDetachedClient } from "@/lib/supabase/server";
import { LookupNote } from "@/components/LookupNote";
import { InviteButton } from "./InviteButton";
import { GetStarted, type SetupState } from "./GetStarted";
import { FinishLink } from "./FinishLink";
import { ExampleCard } from "./ExampleCard";
import { NextOffer } from "./NextOffer";
import { dismissedOffers, type OfferKind } from "@/lib/offers/dismissed";
import { loadGroups } from "@/lib/social/groups";
import { CODE_SERVICES, isCodeSource, type CodeSource } from "@/lib/verification/config";
import { isShelved } from "@/lib/providers/shelved";
import { LiveFeed } from "./LiveFeed";
import { LiveNow, livePosts } from "./LiveNow";
import { groupPosts } from "@/lib/feed/group";
import { PostCard } from "./PostCard";
import { PostGroup } from "./PostGroup";
import { commonLine, mySets } from "@/lib/compare/compare";
import { loadCompareRows } from "@/lib/compare/load";

export function FeedSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading activity">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`${card} animate-pulse`}>
          <div className="flex items-center gap-3">
            <div className="size-12 rounded-full bg-[var(--surface-2)]" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-1/2 rounded bg-[var(--surface-2)]" />
              <div className="h-3 w-1/3 rounded bg-[var(--surface-2)]" />
            </div>
          </div>
          <div className="mt-4 h-16 rounded-2xl bg-[var(--surface-2)]" />
        </div>
      ))}
    </div>
  );
}

/**
 * The Home feed: refreshes stale accounts, then shows who's live and the newest
 * activity from you and your friends (privacy is enforced by the database).
 * Render inside <Suspense>. Pass `userId` of the signed-in user.
 */
export async function Feed({ userId, limit = 40, friendships }: { userId: string; limit?: number; friendships?: ReturnType<typeof loadFriendships> }) {
  const supabase = await createClient();
  // Show what is stored right away; refreshing stale accounts happens after the page is sent (the cron job and
  // LiveFeed's own refresh keep things current, and new items arrive through the "new activity" pill).
  const detached = await createDetachedClient();
  after(() => syncFeed(detached).catch(() => {}));
  const [{ posts, more }, { friends, failed: friendsFailed }, myRows, setupBase] = await Promise.all([
    loadPostsPage(supabase, userId, { limit }),
    friendships ?? loadFriendships(supabase, userId),
    loadCompareRows(supabase, userId).catch(() => []), // only feeds the small "in common" line
    loadSetup(supabase, userId),
  ]);
  const { failed: setupFailed, ...setupRest } = setupBase;
  const setup = { ...setupRest, friends: friends.length };
  const unsure = friendsFailed || setupFailed;
  // Without a friend list we cannot tell a new account from a busy one: no setup nudges or offers then.
  const offer = unsure ? null : await pickOffer(supabase, userId, setup);
  // Someone who already has an app linked and left another half-done gets one calm reminder (the Get started card covers a first link).
  const finishSeen = unsure ? new Set<string>() : await dismissedOffers(userId);
  const finish = !unsure && setup.verified.length > 0 ? (setup.unfinished ?? []).find((u) => !finishSeen.has(`finish-${u.source}`)) : undefined;
  // Home shows one prompt at a time: the Get started card comes first and holds back every other nudge.
  const gettingStarted = !unsure && !(setup.verified.length > 0 && setup.friends > 0);
  const mine = mySets(myRows);
  const now = currentTime();
  const liveIds = new Set(livePosts(posts, now, userId).map((p) => p.id));

  if (posts.length === 0 && unsure) {
    return (
      <div className="flex flex-col gap-4">
        <LiveFeed knownIds={[]} />
        <LookupNote what={friendsFailed ? "your friends' activity" : "your linked apps"} />
      </div>
    );
  }
  if (posts.length === 0) {
    const none = friends.length === 0;
    const linked = setup.verified.length > 0;
    return (
      <div className="flex flex-col gap-4">
        <LiveFeed knownIds={[]} />
        <GetStarted s={setup} />
        {!gettingStarted && finish && <FinishLink {...finish} />}
        {!gettingStarted && !finish && offer && <NextOffer kind={offer} />}
        {!(gettingStarted && none && !linked) && <div className={`${card} relative overflow-hidden text-center`}>
          <EmptyArt glyph={none ? "👋" : "🌙"} />
          <p className="card-title mt-3">{linked ? "Nothing to show yet" : none ? "It's quiet in here" : "Nothing live yet"}</p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--muted)]">
            {linked
              ? `${setup.verified[0]} is linked. Recent activity shows up here within a few minutes and new activity appears as it happens. Your account is only shared with friends if its audience is set to Friends on the Account page.`
              : none
              ? "Tap is better with friends. Invite someone and you'll see what they're up to the moment they do it."
              : "When you or a friend finish a game, it lands here instantly. Make sure your accounts are shared with friends."}
          </p>
          {setup.verified.length > 0 && setup.friends > 0 && (
          <div className="mt-5 flex flex-col items-center gap-3">
            <InviteButton className="h-11 rounded-full bg-[var(--brand)] px-6 text-sm font-semibold text-[var(--brand-ink)]" />
            <p className="text-xs text-[var(--muted)]">
              or <Link href="/friends" className="font-medium text-[var(--fg)] underline underline-offset-4">find people you know</Link>
              {" · "}<Link href="/account" className="font-medium text-[var(--fg)] underline underline-offset-4">link another app</Link>
            </p>
          </div>
          )}
        </div>}
        {none && <ExampleCard />}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {!unsure && <GetStarted s={setup} />}
      {!gettingStarted && finish && <FinishLink {...finish} />}
      {!gettingStarted && !finish && offer && <NextOffer kind={offer} />}
      <LiveFeed knownIds={posts.map((p) => p.id)} />
      <LiveNow posts={posts} now={now} myId={userId} />
      {liveIds.size > 0 && <h2 className="mt-2 px-1 text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">Earlier</h2>}
      {groupPosts(posts.filter((p) => !liveIds.has(p.id))).map((e, i) =>
        e.type === "group" ? (
          <PostGroup key={e.key} posts={e.posts} now={now} index={i} isMe={e.posts[0].author.id === userId} viewerId={userId} />
        ) : (
          <PostCard key={e.post.id} post={e.post} now={now} index={i} isMe={e.post.author.id === userId} viewerId={userId} common={commonLine(e.post, mine)} />
        ),
      )}
      {more && (limit >= 200
        ? <p className="text-center text-xs text-[var(--muted)]">That&apos;s the latest 200. Visit a friend&apos;s profile for their full history.</p>
        : <Link href={`/?n=${limit + 40}`} scroll={false} className="mx-auto inline-flex h-11 items-center rounded-full border border-[var(--border)] px-5 text-sm font-semibold hover:bg-[var(--surface-2)]">Show older activity</Link>)}
    </div>
  );
}

const nameOf = (s: string) => CODE_SERVICES[s as CodeSource]?.name ?? s.charAt(0).toUpperCase() + s.slice(1);

/** Where a new account is in setup. Failures fall back to "nothing done" so the card still guides them. */
async function loadSetup(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<Omit<SetupState, "friends"> & { failed: boolean }> {
  const [{ data: conns, error: connsError }, { count }] = await Promise.all([
    supabase.from("connections").select("source, verified_at, verify_code, verify_expires_at").eq("user_id", userId),
    supabase.from("push_subscriptions").select("endpoint", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  const rows = (conns ?? []) as { source: string; verified_at: string | null; verify_code: string | null; verify_expires_at: string | null }[];
  // Links that were started and never finished (not Steam/Spotify, which have no code; not apps that are switched off).
  const unfinished = rows
    .filter((r) => !r.verified_at && isCodeSource(r.source) && r.source !== "xbox" && !isShelved(r.source))
    .map((r) => ({ source: r.source, name: nameOf(r.source), expired: !r.verify_code || (r.verify_expires_at ? Date.parse(r.verify_expires_at) < Date.now() : false) }));
  return {
    unfinished,
    verified: rows.filter((r) => r.verified_at).map((r) => nameOf(r.source)),
    pending: unfinished[0]?.name ?? null,
    pendingExpired: unfinished[0]?.expired ?? false,
    pushOn: (count ?? 0) > 0,
    /** The connections read failed: "nothing linked" would be a guess, so the Get started card stays away. */
    failed: Boolean(connsError),
  };
}

/**
 * At most one suggestion, and never while the "Get started" card is showing. After a first friend
 * exists: turn on notifications, then (once that is settled) start a circle. Each is shown once.
 */
async function pickOffer(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, s: SetupState): Promise<OfferKind | null> {
  const setupOpen = !(s.verified.length > 0 && s.friends > 0);
  if (setupOpen) return null;
  const seen = await dismissedOffers(userId);
  if (!s.pushOn && !seen.has("push")) return "push";
  if (!seen.has("circle") && (await loadGroups(supabase, userId).catch(() => [{}])).length === 0) return "circle";
  return null;
}
