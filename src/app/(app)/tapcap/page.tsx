import { keepVerified, unverifiedKeys } from "@/lib/feed/unverified";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { card } from "@/components/ui";
import { TapcapView, type TapcapDay } from "@/components/tapcap/TapcapView";
import { breakdownOf, buildSlides, storySig } from "@/lib/feed/stories";
import { isNowPlaying } from "@/lib/feed/music";
import { shapesByDay, usualFor } from "@/lib/tapcap/shape";
import { dayNote, type DayTotals } from "@/lib/tapcap/context";
import { milestoneFor, tapcapLabel, tapcapNumbers } from "@/lib/tapcap/number";
import { viewerTz } from "@/lib/feed/streaks-query";
import { dayKey } from "@/lib/feed/streaks";
import { SHELVED_IN, SHELVED_SOURCES } from "@/lib/providers/shelved";
import type { FeedItem } from "@/lib/providers/types";
import { createClient, getUser } from "@/lib/supabase/server";
import { currentTime } from "@/lib/feed/time";
import { isTapcapOpen, unlockAt } from "@/lib/tapcap/schedule";

export const metadata: Metadata = { title: "Your TapCap · Tap" };

const DAYS = 84; // 12 weeks

export default function TapcapPage(props: PageProps<"/tapcap">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/" className="hit text-sm font-medium underline-offset-4 hover:underline">Home</Link>
      </header>
      <Suspense fallback={<div className={`${card} mt-10 h-96 animate-pulse`} />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

async function Content({ searchParams }: { searchParams: PageProps<"/tapcap">["searchParams"] }) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const tz = await viewerTz();
  const now = currentTime();
  const since = new Date(now - (DAYS + 2) * 86_400_000).toISOString();
  // Own activity only. RLS and the database function enforce what exists; nothing from friends is loaded.
  // The three reads are independent, so they run together instead of one after another.
  const [{ data: p }, rpc, numbers] = await Promise.all([
    supabase.from("profiles").select("id,handle,display_name").eq("id", user.id).maybeSingle(),
    supabase.rpc("tapcap_items", { p_user: user.id, p_since: since }),
    tapcapNumbers(supabase, user.id, tz),
  ]);
  if (!p) redirect("/onboarding");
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

  const today = dayKey(now, tz);
  // Today's TapCap opens at 8 PM in the viewer's time zone. Until then it is not even sent to the page.
  const lockedUntil = isTapcapOpen(today, now, tz) ? null : unlockAt(today, tz);
  // Per-day totals (the same counting as the card) so each day can be set against the person's own recent days.
  const totals = new Map<string, DayTotals>();
  for (const [k, list] of byDay) {
    const groups = breakdownOf(list.filter((x) => !isNowPlaying(x.source, x.kind)));
    totals.set(k, { taps: groups.reduce((n, g) => n + g.n, 0), groups });
  }
  const shapes = shapesByDay(byDay, tz);
  const days: TapcapDay[] = [];
  for (let i = 0; i < DAYS; i++) {
    const day = addDays(today, -i);
    if (lockedUntil && day === today) continue;
    const items = byDay.get(day) ?? [];
    if (!items.length) continue;
    const slides = buildSlides(items, tz, 0, new Date(items[0].occurredAt).getTime());
    if (!slides.length) continue;
    const pretty = day === today ? "today" : new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    days.push({
      day, count: totals.get(day)?.taps ?? items.length, shape: shapes.get(day)!, usual: usualFor(day, shapes),
      story: {
        userId: "__me__", handle: p.handle, name: "You", sig: storySig(items), day,
        label: tapcapLabel(numbers.get(day), pretty), tapcapNo: numbers.get(day), milestone: milestoneFor(numbers.get(day)), note: dayNote(totals, day), slides,
      },
    });
  }

  const wanted = typeof sp.day === "string" ? sp.day : null;
  // While today is locked, the default view is the countdown (no selection), not the latest past day.
  const initial = days.find((d) => d.day === wanted)?.day ?? (lockedUntil ? null : days[0]?.day ?? null);
  return <TapcapView days={days} today={today} initial={initial} me={{ name: p.display_name, handle: p.handle }} lockedUntil={lockedUntil} quietToday={!lockedUntil && !days.some((d) => d.day === today)} />;
}
