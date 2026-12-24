import { currentTime } from "@/lib/feed/time";
import { SHELVED_IN, isShelved } from "@/lib/providers/shelved";
import type { Metadata } from "next";
import { ShareButton } from "@/components/ShareButton";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FriendButton } from "@/components/feed/FriendButton";
import { ReportButton } from "@/components/feed/ReportButton";
import { PostCard } from "@/components/feed/PostCard";
import { PostGroup } from "@/components/feed/PostGroup";
import { groupPosts } from "@/lib/feed/group";
import { Logo } from "@/components/Logo";
import { card } from "@/components/ui";
import { loadPosts } from "@/lib/feed/queries";
import { RANGE_DAYS, buildRecap, type RecapRange } from "@/lib/feed/recap";
import { loadStreaks, viewerTz } from "@/lib/feed/streaks-query";
import { LookupNote } from "@/components/LookupNote";
import { StreaksCard } from "@/components/streaks/StreaksCard";
import { RecapCard } from "@/components/recap/Recap";
import { isMissingFeature } from "@/lib/feed/lookup";
import { keepVerified } from "@/lib/feed/unverified";
import { ProfileHero } from "@/components/profile/ProfileHero";
import { LinkedApps, type LinkedApp } from "@/components/profile/LinkedApps";
import { InCommon } from "@/components/compare/InCommon";
import { compare } from "@/lib/compare/compare";
import { loadCompareRows } from "@/lib/compare/load";
import { NoSuchPerson } from "@/components/social/NoSuchPerson";
import { InvitedNote } from "@/components/social/InvitedNote";
import { SafetyMenu } from "@/components/social/SafetyMenu";
import { isMuted, relationTo } from "@/lib/social/queries";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile · Tap" };

export default function ProfilePage(props: PageProps<"/u/[handle]">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/friends" className="hit text-sm font-medium underline-offset-4 hover:underline">Friends</Link>
      </header>
      <Suspense fallback={<div className={`${card} mt-10 h-40 animate-pulse`} />}>
        <Profile params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Profile({ params, searchParams }: { params: PageProps<"/u/[handle]">["params"]; searchParams: PageProps<"/u/[handle]">["searchParams"] }) {
  const { handle } = await params;
  const sp = await searchParams;
  const range: RecapRange = sp.range === "month" ? "month" : "week";
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const { data: p } = await supabase
    .from("profiles").select("id,handle,display_name,bio,avatar_url").eq("handle", handle.toLowerCase()).maybeSingle();
  // A missing username and a block look the same on purpose.
  if (!p) return <NoSuchPerson handle={handle} signedIn />;
  if (p.id !== user.id) {
    const { data: blocked } = await supabase.rpc("blocked_either", { p_user: p.id });
    if (blocked) return <NoSuchPerson handle={handle} signedIn />;
  }

  const since = new Date(currentTime() - RANGE_DAYS[range] * 86_400_000).toISOString();
  const isFriend = p.id !== user.id;
  const [relation, muted, posts, recapRows, linked, myRows, theirRows] = await Promise.all([
    relationTo(supabase, user.id, p.id),
    isMuted(supabase, user.id, p.id),
    loadPosts(supabase, user.id, { userId: p.id, limit: 20 }),
    // RLS already hides paused apps, paused sharing and audience-restricted items from this viewer.
    supabase
      .from("items")
      .select("id,source,kind,title,detail,payload,occurred_at").not("source", "in", SHELVED_IN)
      .eq("user_id", p.id)
      .gte("occurred_at", since)
      .order("occurred_at", { ascending: false })
      .limit(1000),
    // Verified, unpaused apps this person shares with the viewer (checked in the database).
    supabase.rpc("profile_linked_apps", { p_user: p.id }),
    // For "in common": recent comparable activity from both sides (RLS limits theirs to what they share with you).
    isFriend ? loadCompareRows(supabase, user.id).catch(() => []) : Promise.resolve([]),
    isFriend ? loadCompareRows(supabase, p.id).catch(() => []) : Promise.resolve([]),
  ]);
  const common = relation.state === "friends" ? compare(myRows, theirRows) : null;
  // Which of these apps were linked without proof (the function exists only after pending-sql/instant_link.sql).
  const { data: unv, error: unvError } = await supabase.rpc("unverified_sources", { p_users: [p.id] });
  // Not installed yet is fine (nothing is unproven); any other failure means we cannot tell, so the recap is held back.
  const unvFailed = Boolean(unvError) && !isMissingFeature(unvError);
  const unverifiedSet = new Set(((unv ?? []) as { source: string }[]).map((u) => u.source));
  const linkedApps = ((linked.data ?? []) as LinkedApp[]).filter((a) => !isShelved(a.source)).map((a) => ({ ...a, unverified: unverifiedSet.has(a.source) }));
  const tz = await viewerTz();
  const recap = buildRecap(
    keepVerified(unvFailed ? [] : recapRows.data ?? [], unverifiedSet.size ? new Set([...unverifiedSet].map((s) => `${p.id}:${s}`)) : new Set(), p.id).map((r) => ({
      id: r.id, source: r.source, kind: r.kind, title: r.title, detail: r.detail,
      payload: (r.payload ?? {}) as Record<string, unknown>, occurredAt: r.occurred_at,
    })),
    tz,
  );
  const streaks = (await loadStreaks(supabase, [p.id], tz)).get(p.id); // undefined: the read failed
  const now = currentTime();
  const canSee = relation.state === "friends" || relation.state === "self";

  return (
    <>
      <ProfileHero
        name={p.display_name}
        handle={p.handle}
        avatarUrl={p.avatar_url}
        bio={p.bio}
        sources={linkedApps.map((x) => x.source)}
        streak={canSee ? streaks?.overall : undefined}
        recap={canSee && !unvFailed ? recap : null}
        rangeLabel={range === "month" ? "· 30d" : "· 7d"}
        actions={
          relation.state === "self" ? (
            <>
              <ShareButton />
              <Link href="/profile?edit=1" className="h-10 rounded-full border border-[var(--brand)] px-4 text-sm leading-10 font-semibold">Edit</Link>
            </>
          ) : (
            <FriendButton relation={relation} userId={p.id} name={p.display_name} />
          )
        }
      />
      {sp.invited === "1" && <InvitedNote relation={relation.state} name={p.display_name} />}
      {relation.state !== "self" && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <ReportButton userId={p.id} />
          <SafetyMenu userId={p.id} name={p.display_name} muted={muted} />
        </div>
      )}

      <LinkedApps apps={linkedApps} addMore={relation.state === "self"} />
      {relation.state === "self" && linkedApps.length === 0 && (
        <Link href="/account" className={`${card} mt-6 block text-center`}>
          <span className="block font-semibold">Link your first app</span>
          <span className="mt-1 block text-sm text-[var(--muted)]">Your streaks, recap and activity fill this page as soon as one is linked.</span>
        </Link>
      )}

      {common && <InCommon c={common} name={p.display_name} />}

      {(relation.state === "friends" || relation.state === "self") && !streaks && <LookupNote what="streaks" className="mt-8" />}
      {(relation.state === "friends" || relation.state === "self") && streaks && <StreaksCard overall={streaks.overall} apps={streaks.apps} isMe={relation.state === "self"} />}

      {(relation.state === "friends" || relation.state === "self") && unvFailed && <LookupNote what="the recap" className="mt-8" />}
      {(relation.state === "friends" || relation.state === "self") && !unvFailed && (
        <RecapCard recap={recap} range={range} handle={p.handle} name={p.display_name} isSelf={relation.state === "self"} />
      )}

      <h2 className="eyebrow mt-8">Recent taps</h2>
      {posts.length === 0 ? (
        <div className={`${card} mt-3 text-center`}>
          <div className="text-3xl" aria-hidden>{relation.state === "friends" || relation.state === "self" ? "🌙" : "🔒"}</div>
          <p className="mt-2 font-semibold">
            {relation.state === "friends" || relation.state === "self" ? "Nothing to show yet" : "Activity is for friends"}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {relation.state === "friends" || relation.state === "self"
              ? "New games and milestones appear here once an account is linked and shared with friends."
              : "Become friends to see what they're up to."}
          </p>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-4">
          {groupPosts(posts).map((e, i) =>
            e.type === "group" ? (
              <PostGroup key={e.key} posts={e.posts} now={now} index={i} isMe={e.posts[0].author.id === user.id} viewerId={user.id} />
            ) : (
              <PostCard key={e.post.id} post={e.post} now={now} index={i} isMe={e.post.author.id === user.id} viewerId={user.id} />
            ),
          )}
        </div>
      )}
    </>
  );
}
