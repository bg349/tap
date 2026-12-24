import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AutoMarkRead } from "@/components/notifications/AutoMarkRead";
import { NotificationRow, type RowData } from "@/components/notifications/NotificationRow";
import { NotificationsLive } from "@/components/notifications/NotificationsLive";
import { Icon } from "@/components/shell/Icon";
import { EmptyArt } from "@/components/EmptyArt";
import { card } from "@/components/ui";
import { currentTime, timeAgo } from "@/lib/feed/time";
import { startOfDay } from "@/lib/feed/day";
import { viewerTz } from "@/lib/feed/streaks-query";
import { loadNotifications } from "@/lib/notifications/queries";
import { createClient, getUser } from "@/lib/supabase/server";
import { MarkAll } from "./MarkAll";
import { PushSettings } from "@/components/notifications/PushSettings";
import { ensureVapid } from "@/lib/push/vapid";

async function Settings({ userId }: { userId: string }) {
  const supabase = await createClient();
  // One read for all switches. If a newer column isn't installed yet, fall back to the original four so the page still works.
  type Prefs = { friend_request?: boolean; friend_accepted?: boolean; reaction?: boolean; comment?: boolean; join_in?: boolean; tapcap?: boolean; tapcap_hour?: number | null; quiet_start?: number | null; quiet_end?: number | null };
  const full = await supabase
    .from("push_prefs").select("friend_request,friend_accepted,reaction,comment,join_in,tapcap,tapcap_hour,quiet_start,quiet_end").eq("user_id", userId).maybeSingle();
  const row: Prefs | null = full.error
    ? ((await supabase.from("push_prefs").select("friend_request,friend_accepted,reaction,comment").eq("user_id", userId).maybeSingle()).data as Prefs | null)
    : (full.data as Prefs | null);
  const pp = row, pj = row, pt = row, pq = row;
  const quiet = pq && typeof pq.quiet_start === "number" && typeof pq.quiet_end === "number" ? { start: pq.quiet_start, end: pq.quiet_end } : null;
  let vapidKey = "";
  try {
    const { data: pk } = await supabase.rpc("push_public_key");
    vapidKey = (pk as string | null) ?? "";
    if (!vapidKey && process.env.CRON_SECRET) {
      const v = await ensureVapid(supabase, process.env.CRON_SECRET);
      vapidKey = v?.public_key ?? "";
    }
  } catch {}
  const prefs = {
    friend_request: pp?.friend_request ?? true, friend_accepted: pp?.friend_accepted ?? true,
    reaction: pp?.reaction ?? true, comment: pp?.comment ?? true, join_in: pj?.join_in ?? true, tapcap: pt?.tapcap ?? true,
  };
  return (
    <section id="settings" className="scroll-mt-6">
      <h2 className="eyebrow mt-10 mb-1">Settings</h2>
      <p className="mb-3 text-sm text-[var(--muted)]">Pick what Tap may nudge you about, and when.</p>
      <PushSettings initial={prefs} vapidKey={vapidKey} tapcapHour={pt?.tapcap_hour ?? null} quiet={quiet} />
    </section>
  );
}

export const metadata: Metadata = { title: "Notifications · Tap" };

export default function NotificationsPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 py-8 sm:py-12">
      <Suspense fallback={<div className={`${card} h-48 animate-pulse`} />}>
        <Notifications />
      </Suspense>
    </main>
  );
}

/** "Today" starts at the viewer's own midnight (the server runs in UTC, so setHours would be wrong for everyone else). */
const bucketOf = (iso: string, now: number, tz: string) => {
  const t = new Date(iso).getTime();
  if (t >= startOfDay(now, tz)) return "Today";
  if (t >= now - 7 * 864e5) return "This week";
  return "Earlier";
};

async function Notifications() {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  // Answered friend requests no longer need to linger.
  const list = (await loadNotifications(supabase)).filter((n) => n.type !== "friend_request" || n.pendingFriendshipId);
  const now = currentTime();
  const tz = await viewerTz();
  const unread = list.filter((n) => !n.read).length;

  const groups = new Map<string, RowData[]>();
  for (const n of list) {
    const b = bucketOf(n.createdAt, now, tz);
    const row: RowData = {
      id: n.id, type: n.type, read: n.read, ago: timeAgo(n.createdAt, now), name: n.actor.displayName, avatarUrl: n.actor.avatarUrl,
      handle: n.actor.handle, emoji: n.emoji, detail: n.detail, itemTitle: n.itemTitle, itemId: n.itemId, pendingFriendshipId: n.pendingFriendshipId,
    };
    const rows = groups.get(b) ?? [];
    // Several reactions on one post become one row ("Ana and 2 others reacted"), not a pile.
    const same = n.type === "reaction" && n.itemId ? rows.find((r) => r.type === "reaction" && r.itemId === n.itemId) : undefined;
    if (same) {
      if (n.actor.handle !== same.handle && !(same.others ?? []).includes(n.actor.displayName)) same.others = [...(same.others ?? []), n.actor.displayName];
      same.ids = [...(same.ids ?? [same.id]), n.id];
      if (!n.read) same.read = false;
    } else {
      groups.set(b, [...rows, row]);
    }
  }

  return (
    <>
      <NotificationsLive />
      <AutoMarkRead />
      <div className="flex items-center justify-between gap-3">
        <div className="page-head min-w-0"><span className="tile shrink-0"><Icon name="notifications" className="size-6" /></span><h1>Notifications</h1></div>
        {unread > 0 && <MarkAll />}
      </div>
      {list.length === 0 ? (
        <div className={`${card} mt-8 text-center`}>
          <EmptyArt glyph="🔔" dots={["❤️", "👋", "🔥"]} />
          <p className="mt-2 font-display text-lg font-bold">You&apos;re all caught up</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Friend requests and reactions to your activity will show up here.
          </p>
        </div>
      ) : (
        ["Today", "This week", "Earlier"].map((b) => {
          const rows = groups.get(b);
          if (!rows) return null;
          return (
            <section key={b}>
              <h2 className="eyebrow mt-8 mb-2">{b}</h2>
              <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)]">
                {rows.map((r) => <NotificationRow key={r.id} n={r} />)}
              </ul>
            </section>
          );
        })
      )}
      <Suspense fallback={<div className={`${card} mt-10 h-48 animate-pulse`} />}>
        <Settings userId={user.id} />
      </Suspense>
    </>
  );
}
