import { keepVerified, unverifiedKeys } from "@/lib/feed/unverified";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo, PageHead } from "@/components/Logo";
import { FirstMonthView } from "@/components/firstmonth/FirstMonthView";
import { card } from "@/components/ui";
import { buildFirstMonth, firstMonthWindow } from "@/lib/firstmonth/build";
import { currentTime } from "@/lib/feed/time";
import { viewerTz } from "@/lib/feed/streaks-query";
import { SHELVED_IN } from "@/lib/providers/shelved";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My first month · Tap" };

export default function FirstMonthPage() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/account" className="hit text-sm font-medium underline-offset-4 hover:underline">Account</Link>
      </header>
      <Suspense fallback={<div className={`${card} mt-10 h-96 animate-pulse`} />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const tz = await viewerTz();
  const now = currentTime();
  const { data: p } = await supabase.from("profiles").select("id,handle,display_name,created_at,sharing_paused").eq("id", user.id).maybeSingle();
  if (!p) redirect("/onboarding");
  if (p.sharing_paused) return <Note title="Sharing is paused" body="Your first month card only uses what you share with friends, so it is empty while sharing is paused. Turn sharing back on in Account and it will appear." />;

  const { from, to } = firstMonthWindow(p.created_at, now);
  // The picture is meant to be posted, so it uses only what a friend could see: verified, not paused, shared with friends
  // (not "Only me", not Close friends), and never an item the owner hid. The owner's own access would show all of it.
  const { data: conns } = await supabase.from("connections").select("source").eq("user_id", p.id).eq("audience", "friends").eq("paused", false).not("verified_at", "is", null);
  const shared = (conns ?? []).map((c) => c.source as string);
  if (!shared.length) return <Note title="Nothing to show yet" body="Link an app and share it with friends. Your first month card is made from what you share, and it fills in as you go." />;
  const { data } = await supabase
    .from("items").select("id,source,kind,title,detail,payload,occurred_at").not("source", "in", SHELVED_IN)
    .eq("user_id", p.id).eq("hidden", false).in("source", shared)
    .gte("occurred_at", new Date(from).toISOString()).lte("occurred_at", new Date(to).toISOString())
    .order("occurred_at", { ascending: false }).limit(3000);
  const rows = keepVerified(data ?? [], await unverifiedKeys(supabase, [p.id]), p.id);
  const items = rows.map((r) => ({ id: r.id, source: r.source, kind: r.kind, title: r.title, detail: r.detail, payload: r.payload ?? {}, occurredAt: r.occurred_at }));
  const d = buildFirstMonth(items, { name: p.display_name, handle: p.handle, joinedAt: p.created_at }, now, tz);
  if (!d) return <Note title="Nothing to show yet" body="Once your linked apps have something shared, your first month card appears here. It starts the day you joined." />;
  return <FirstMonthView data={d} />;
}

function Note({ title, body }: { title: string; body: string }) {
  return (
    <>
      <PageHead icon="tapcap" title="My first month" />
      <section className={`${card} rise mt-6 text-center`}>
        <h2 className="card-title">{title}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">{body}</p>
        <Link href="/account" className="mt-5 inline-flex h-11 items-center rounded-full bg-[var(--brand)] px-6 text-sm font-semibold text-[var(--brand-ink)]">Go to Account</Link>
      </section>
    </>
  );
}
