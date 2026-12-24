import { redirect } from "next/navigation";
import { Suspense } from "react";
import { pendingCircleToken } from "@/lib/social/circle-invites";
import { SHELVED_IN } from "@/lib/providers/shelved";
import { Feed, FeedSkeleton } from "@/components/feed/Feed";
import { AppShell } from "@/components/shell/AppShell";
import { currentTime } from "@/lib/feed/time";
import { buildSlides, storySig, type Story } from "@/lib/feed/stories";
import { milestoneFor, tapcapLabel, tapcapNumbers } from "@/lib/tapcap/number";
import { loadStreaks, viewerTz } from "@/lib/feed/streaks-query";
import { dayKey } from "@/lib/feed/streaks";
import type { FeedItem } from "@/lib/providers/types";
import { loadFriendships } from "@/lib/social/queries";
import { createClient, getUser } from "@/lib/supabase/server";
import { LookupNote } from "@/components/LookupNote";
import { GroupTabs } from "./GroupTabs";
import { FriendsRow, type Friend } from "./FriendsRow";
import { isTapcapOpen } from "@/lib/tapcap/schedule";

/** Logged-in homepage. Returns null when signed out so the caller can show the landing page. */
export async function HomeFeed({ notice, limit = 40 }: { notice?: string; limit?: number } = {}) {
  const user = await getUser();
  if (!user) return null;
  const circle = await pendingCircleToken();
  if (circle) redirect(`/circle/${circle}`);
  const name =
    (typeof user.user_metadata?.chesscom === "string" && user.user_metadata.chesscom) ||
    user.email?.split("@")[0] ||
    "You";

  // Loaded once and shared by the stories row and the feed (both need the friend list).
  const friendships = createClient().then((sb) => loadFriendships(sb, user.id));
  return (
    <AppShell>
      <h1 className="sr-only">Home</h1>
      {notice && <p role="status" className="mb-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm font-medium">{notice}</p>}
      <Suspense fallback={<div className="h-24" />}>
        <Friends userId={user.id} name={name} friendships={friendships} />
      </Suspense>
      <Suspense fallback={null}>
        <div className="mt-4"><GroupTabs /></div>
      </Suspense>
      <div className="mt-5">
        <Suspense fallback={<FeedSkeleton />}>
          <Feed userId={user.id} limit={limit} friendships={friendships} />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Friends({ userId, name, friendships }: { userId: string; name: string; friendships: ReturnType<typeof loadFriendships> }) {
  const supabase = await createClient();
  const [{ friends, failed }, { data: me }] = await Promise.all([
    friendships,
    supabase.from("profiles").select("display_name,avatar_url,handle").eq("id", userId).maybeSingle(),
  ]);
  if (failed) return <LookupNote what="your friends" />;
  const now = currentTime();
  // Daily recap stories: only rows the viewer may already see (RLS hides paused apps / audience limits).
  const tz = await viewerTz();
  const ids = [userId, ...friends.map(({ person }) => person.id)];
  const since = new Date(now - 40 * 3600_000).toISOString();
  const { data: rows } = await supabase
    .from("items")
    .select("user_id,source,kind,title,detail,payload,occurred_at,id").not("source", "in", SHELVED_IN)
    .in("user_id", ids)
    .gte("occurred_at", since)
    .order("occurred_at", { ascending: false })
    .limit(1500); // headroom so one very chatty friend cannot crowd quiet friends out of the reel
  const byUser = new Map<string, FeedItem[]>();
  for (const r of rows ?? []) {
    const list = byUser.get(r.user_id) ?? [];
    list.push({ id: r.id, source: r.source, kind: r.kind, title: r.title, detail: r.detail, payload: r.payload ?? {}, occurredAt: r.occurred_at } as FeedItem);
    byUser.set(r.user_id, list);
  }
  // "Active" and "new" rings come from the same rows as the stories, so a quiet friend is never hidden behind a chatty one's newer posts.
  const latest = new Map<string, number>();
  for (const [uid, list] of byUser) latest.set(uid, Math.max(...list.map((i) => new Date(i.occurredAt).getTime())));
  const row: Friend[] = friends.map(({ person: f }) => {
    const t = latest.get(f.id) ?? 0;
    return { id: f.id, handle: f.handle, name: f.displayName, avatarUrl: f.avatarUrl, active: now - t < 15 * 60_000, hasNew: now - t < 24 * 3600_000 };
  });
  const [streaks, myNumbers] = await Promise.all([loadStreaks(supabase, ids, tz), tapcapNumbers(supabase, userId, tz)]);
  const myNo = myNumbers.get(dayKey(now, tz));
  const tapcapOpen = isTapcapOpen(dayKey(now, tz), now, tz); // stories stay live all day; only the TapCap card waits for 8 PM
  const mk = (id: string, handle: string, nm: string, avatarUrl?: string | null): Story | null => {
    const real = id === "__me__" ? userId : id;
    const items = byUser.get(real) ?? [];
    const slides = buildSlides(items, tz, streaks.get(real)?.overall.current ?? 0, now);
    if (!slides.length) return null;
    const own = id === "__me__" && myNo && tapcapOpen ? { tapcapNo: myNo, milestone: milestoneFor(myNo), label: tapcapLabel(myNo, "today") } : {};
    return { userId: id, handle, name: nm, avatarUrl, sig: storySig(items), day: dayKey(now, tz), slides, ...(tapcapOpen ? {} : { live: true }), ...own };
  };
  const stories = [
    mk("__me__", "", "You", me?.avatar_url),
    ...friends.map(({ person: f }) => mk(f.id, f.handle, f.displayName, f.avatarUrl)),
  ].filter((s): s is Story => !!s);
  return <FriendsRow me={{ name: me?.display_name || name, avatarUrl: me?.avatar_url, handle: me?.handle }} friends={row} stories={stories} />;
}
