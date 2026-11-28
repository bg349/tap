import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { card } from "@/components/ui";
import { TapcapArchive, type ArchiveDay } from "@/components/stories/TapcapArchive";
import { buildSlides, storySig } from "@/lib/feed/stories";
import { viewerTz } from "@/lib/feed/streaks-query";
import { dayKey } from "@/lib/feed/streaks";
import { SHELVED_IN } from "@/lib/providers/shelved";
import type { FeedItem } from "@/lib/providers/types";
import { relationTo } from "@/lib/social/queries";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tapcap archive · Tap" };

const DAYS = 84; // 12 weeks

export default function TapcapsPage(props: PageProps<"/u/[handle]/tapcaps">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/friends" className="text-sm font-medium underline-offset-4 hover:underline">Friends</Link>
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

  const tz = await viewerTz();
  const now = Date.now();
  const since = new Date(now - (DAYS + 2) * 86_400_000).toISOString();
  // RLS hides anything this viewer isn't allowed to see (paused apps, private sessions, audience, blocks, deleted rows).
  const { data } = await supabase
    .from("items").select("id,source,kind,title,detail,payload,occurred_at").not("source", "in", SHELVED_IN)
    .eq("user_id", p.id).gte("occurred_at", since).order("occurred_at", { ascending: false }).limit(3000);
  const byDay = new Map<string, FeedItem[]>();
  for (const r of data ?? []) {
    const it = { id: r.id, source: r.source, kind: r.kind, title: r.title, detail: r.detail, payload: r.payload ?? {}, occurredAt: r.occurred_at } as FeedItem;
    const k = dayKey(r.occurred_at, tz);
    const list = byDay.get(k);
    if (list) list.push(it); else byDay.set(k, [it]);
  }

  const today = dayKey(now, tz);
  const days: ArchiveDay[] = [];
  let total = 0;
  for (let i = DAYS - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const items = byDay.get(day) ?? [];
    let story: ArchiveDay["story"] = null;
    if (items.length) {
      const ts = new Date(items[0].occurredAt).getTime();
      const slides = buildSlides(items, tz, 0, ts);
      if (slides.length) {
        const pretty = day === today ? "today" : new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
        story = {
          userId: isSelf ? "__me__" : p.id, handle: p.handle, name: isSelf ? "You" : p.display_name, avatarUrl: p.avatar_url,
          sig: storySig(items), label: `Tapcap · ${pretty}`, slides,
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
        <Link href={isSelf ? "/profile" : `/u/${p.handle}`} className="text-sm text-[var(--muted)] underline-offset-4 hover:underline">← {isSelf ? "Profile" : `@${p.handle}`}</Link>
        <h1 className="truncate text-3xl font-semibold tracking-tight">{isSelf ? "Your" : `${p.display_name}'s`} Tapcaps</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{total} {total === 1 ? "day" : "days"} to replay in the last 12 weeks. Tap a highlighted day.</p>
      </div>
      <section className={`${card} rise mt-6`}>
        <div className="eyebrow mb-3">{months.length > 1 ? "Last 12 weeks" : "This month"}</div>
        <TapcapArchive days={days} me={isSelf ? { name: p.display_name, handle: p.handle } : undefined} />
      </section>
      {total === 0 && <p className="mt-6 text-center text-sm text-[var(--muted)]">No Tapcaps yet. They appear on days with shared activity.</p>}
    </>
  );
}
