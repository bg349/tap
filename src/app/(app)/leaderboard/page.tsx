import type { Metadata } from "next";
import Link from "next/link";
import { FadeScroll } from "@/components/FadeScroll";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHead, Logo } from "@/components/Logo";
import { Board } from "@/components/leaderboard/Board";
import { card } from "@/components/ui";
import { viewerTz } from "@/lib/feed/streaks-query";
import { LB_CATEGORIES, LB_RANGES, lbUnit, loadLeaderboard, type LbCategory, type LbRange } from "@/lib/social/leaderboard";
import { createClient, getUser } from "@/lib/supabase/server";
import { ProviderIcon } from "@/components/ProviderIcon";

export const metadata: Metadata = { title: "Leaderboard · Tap" };

export default function LeaderboardPage(props: PageProps<"/leaderboard">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
      </header>
      <PageHead icon="leaderboard" title="Leaderboard" sub="How you and your friends compare. Today resets at your midnight; Week and Month look back 7 and 30 days. Each circle has its own board too." />
      <Suspense fallback={<div className={`${card} mt-6 h-64 animate-pulse`} />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/leaderboard">["searchParams"] }) {
  const user = await getUser();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const range: LbRange = LB_RANGES.some((r) => r.id === sp.range) ? (sp.range as LbRange) : "today";
  const cat: LbCategory = LB_CATEGORIES.some((c) => c.id === sp.cat) ? (sp.cat as LbCategory) : "overall";

  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("handle,display_name,avatar_url").eq("id", user.id).maybeSingle();
  if (!profile) redirect("/onboarding");
  const me = {
    id: user.id,
    handle: profile.handle as string,
    displayName: profile.display_name as string,
    avatarUrl: (profile.avatar_url as string | null) ?? null,
  };
  const { boards, friendCount } = await loadLeaderboard(supabase, me, range, undefined, await viewerTz());
  const meta = LB_CATEGORIES.find((c) => c.id === cat)!;
  const href = (c: LbCategory, r: LbRange) => `/leaderboard?cat=${c}&range=${r}`;

  return (
    <>
      <FadeScroll className="no-scrollbar -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1">
        {LB_CATEGORIES.map((c) => (
          <Link
            key={c.id}
            href={href(c.id, range)}
            scroll={false}
            aria-current={c.id === cat ? "true" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              c.id === cat
                ? "border-transparent bg-[var(--brand)] text-[var(--brand-ink)]"
                : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
            }`}
          >
            {c.source ? <ProviderIcon source={c.source} className="size-4" /> : <span aria-hidden>{c.emoji}</span>} {c.label}
          </Link>
        ))}
      </FadeScroll>
      <div className="mt-3 flex max-w-full flex-wrap items-center gap-1 self-start rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-medium shadow-[var(--shadow)]">
        {LB_RANGES.map((r) => (
          <Link
            key={r.id}
            href={href(cat, r.id)}
            scroll={false}
            aria-current={range === r.id ? "true" : undefined}
            className={`hit rounded-full px-3 py-1 transition-colors ${range === r.id ? "bg-[var(--fg)] text-[var(--bg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
          >
            {r.label}
          </Link>
        ))}
      </div>
      <Board key={`${cat}-${range}`} rows={boards[cat]} unit={lbUnit(cat, range)} counts={meta.counts} windowLabel={range === "today" ? "today" : range === "all" ? "so far" : `this ${range}`} emoji={meta.emoji} source={meta.source} friendCount={friendCount} />
    </>
  );
}
