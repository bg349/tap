import { keepVerified, unverifiedKeys } from "@/lib/feed/unverified";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { card } from "@/components/ui";
import { TapcapArchive, type ArchiveDay } from "@/components/stories/TapcapArchive";
import { buildSlides, storySig } from "@/lib/feed/stories";
import { milestoneFor, tapcapLabel, tapcapNumbers } from "@/lib/tapcap/number";
import { viewerTz } from "@/lib/feed/streaks-query";
import { dayKey } from "@/lib/feed/streaks";
import { SHELVED_IN, SHELVED_SOURCES } from "@/lib/providers/shelved";
import type { FeedItem } from "@/lib/providers/types";
import { relationTo } from "@/lib/social/queries";
import { createClient, getUser } from "@/lib/supabase/server";
import { currentTime } from "@/lib/feed/time";
import { isTapcapOpen } from "@/lib/tapcap/schedule";

export const metadata: Metadata = { title: "TapCap archive · Tap" };

const MAX_DAYS = 84; // 12 weeks

export default function TapCapsPage(props: PageProps<"/u/[handle]/tapcaps">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/friends" className="hit text-sm font-medium underline-offset-4 hover:underline">Friends</Link>
      </header>
      <Suspense fallback={<div className={`${card} mt-10 h-64 animate-pulse`} />}>
        <Archive params={props.params} />
      </Suspense>
    </main>
  );
}

function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

async function Archive({ params }: { params: PageProps<"/u/[handle]/tapcaps">["params"] }) {
  const { handle } = await params;
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("id,handle,display_name,avatar_url").eq("handle", handle.toLowerCase()).maybeSingle();
  if (!p) notFound();
  const relation = await relationTo(supabase, user.id, p.id);
  const isSelf = relation.state === "self";
  if (!isSelf && relation.state !== "friends") redirect(`/u/${p.handle}`);

  // The owner's "how far back" setting (null = all time). Owners always see everything.
  const { data: lim } = await supabase.from("profiles").select("tapcap_days").eq("id", p.id).maybeSingle();
  const limit = (lim as { tapcap_days?: number | null } | null)?.tapcap_days ?? null;
  const DAYS = isSelf || !limit ? MAX_DAYS : Math.min(MAX_DAYS, limit);

  const tz = await viewerTz();
  const now = currentTime();
  const since = new Date(now - (DAYS + 2) * 86_400_000).toISOString();
  // RLS hides anything this viewer isn't allowed to see (paused apps, private sessions, audience, blocks, deleted rows).
  // Enforced in the database: tapcap_items clamps friends to the owner's window.
  const rpc = await supabase.rpc("tapcap_items", { p_user: p.id, p_since: since });
  const data = rpc.error
    ? (await supabase.from("items").select("id,source,kind,title,detail,payload,occurred_at").not("source", "in", SHELVED_IN)
        .eq("user_id", p.id).gte("occurred_at", since).order("occurred_at", { ascending: false }).limit(3000)).data
    : (rpc.data as { id: string; source: string; kind: string; title: string; detail: string | null; payload: unknown; occurred_at: string }[] | null)?.filter((r) => !(SHELVED_SOURCES as readonly string[]).includes(r.source));
  const unv = await unverifiedKeys(supabase, [p.id]);
  const byDay = new Map<string, FeedItem[]>();
  for (const r of keepVerified(data ?? [], unv, p.id)) {
    const it = { id: r.id, source: r.source, kind: r.kind, title: r.title, detail: r.detail, payload: r.payload ?? {}, occurredAt: r.occurred_at } as FeedItem;
    const k = dayKey(r.occurred_at, tz);
    const list = byDay.get(k);
    if (list) list.push(it); else byDay.set(k, [it]);
  }

  // "TapCap No. N" counts every active day, including days in apps this viewer cannot see. For a friend the gaps would
  // give those days away, so only the owner sees numbers and milestones; a friend gets plain dates.
  const numbers = isSelf ? await tapcapNumbers(supabase, p.id, tz) : new Map<string, number>();
  const today = dayKey(now, tz);
  const todayLocked = !isTapcapOpen(today, now, tz); // today's TapCap opens at 8 PM (viewer's time zone)
  const days: ArchiveDay[] = [];
  let total = 0;
  for (let i = DAYS - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const items = byDay.get(day) ?? [];
    let story: ArchiveDay["story"] = null;
    if (items.length) {
      const ts = new Date(items[0].occurredAt).getTime();
      const slides = buildSlides(items, tz, 0, ts);
      if (slides.length && day === today && todayLocked) {
        // Locked until 8 PM: your own cell still links to the countdown, but no content is sent; friends see nothing yet.
        if (isSelf) {
          story = { userId: "__me__", handle: p.handle, name: "You", avatarUrl: p.avatar_url, sig: "locked", day, label: tapcapLabel(numbers.get(day), "today"), slides: [] };
        }
      } else if (slides.length) {
        const pretty = day === today ? "today" : new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
        story = {
          userId: isSelf ? "__me__" : p.id, handle: p.handle, name: isSelf ? "You" : p.display_name, avatarUrl: p.avatar_url,
          sig: storySig(items), day, label: tapcapLabel(numbers.get(day), pretty), tapcapNo: numbers.get(day), milestone: milestoneFor(numbers.get(day)), slides,
        };
        total++;
      }
    }
    days.push({ day, count: items.length, story });
  }

  const months = [...new Set(days.map((d) => d.day.slice(0, 7)))];
  return (
    <>
      <div className="mt-6">
        <Link href={`/u/${p.handle}`} className="text-sm text-[var(--muted)] underline-offset-4 hover:underline">← {isSelf ? "Profile" : `@${p.handle}`}</Link>
        <h1 className="truncate text-3xl font-semibold tracking-tight">{isSelf ? "Your" : `${p.display_name}'s`} TapCaps</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{total} {total === 1 ? "day" : "days"} to replay in the last {DAYS === 84 ? "12 weeks" : DAYS === 1 ? "day" : `${DAYS} days`}. Tap a highlighted day.</p>
      </div>
      <section className={`${card} rise mt-6`}>
        <div className="eyebrow mb-3">{DAYS === 84 ? (months.length > 1 ? "Last 12 weeks" : "This month") : DAYS === 1 ? "Today" : `Last ${DAYS} days`}</div>
        <TapcapArchive days={days} me={isSelf ? { name: p.display_name, handle: p.handle } : undefined} />
      </section>
      {total === 0 && <p className="mt-6 text-center text-sm text-[var(--muted)]">No TapCaps yet. They appear on days with shared taps.</p>}
    </>
  );
}
