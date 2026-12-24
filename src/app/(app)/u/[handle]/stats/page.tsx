import { keepVerified, unverifiedKeys } from "@/lib/feed/unverified";
import type { Metadata } from "next";
import { SHELVED_IN } from "@/lib/providers/shelved";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { Bars, Line } from "@/components/recap/Spark";
import { card } from "@/components/ui";
import { buildSourceStats, dailySeries, dayStreak, STATS_DAYS } from "@/lib/feed/stats";
import { currentTime } from "@/lib/feed/time";
import { viewerTz } from "@/lib/feed/streaks-query";
import { dayKey } from "@/lib/feed/streaks";
import { getProvider } from "@/lib/providers/registry";
import { relationTo } from "@/lib/social/queries";
import { createClient, getUser } from "@/lib/supabase/server";
import { ProviderIcon } from "@/components/ProviderIcon";

export const metadata: Metadata = { title: "Stats · Tap" };

export default function StatsPage(props: PageProps<"/u/[handle]/stats">) {
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
        <Link href="/friends" className="hit text-sm font-medium underline-offset-4 hover:underline">Friends</Link>
      </header>
      <Suspense fallback={<div className={`${card} mt-10 h-40 animate-pulse`} />}>
        <Stats params={props.params} />
      </Suspense>
    </main>
  );
}

async function Stats({ params }: { params: PageProps<"/u/[handle]/stats">["params"] }) {
  const { handle } = await params;
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("id,handle,display_name").eq("handle", handle.toLowerCase()).maybeSingle();
  if (!p) notFound();
  const relation = await relationTo(supabase, user.id, p.id);
  if (relation.state !== "self" && relation.state !== "friends") redirect(`/u/${p.handle}`);

  const now = currentTime();
  const tz = await viewerTz();
  const since = new Date(now - STATS_DAYS * 86_400_000).toISOString();
  // RLS hides anything this viewer isn't allowed to see (paused apps, master pause, audience).
  const { data } = await supabase
    .from("items").select("id,source,kind,title,detail,payload,occurred_at").not("source", "in", SHELVED_IN)
    .eq("user_id", p.id).gte("occurred_at", since).order("occurred_at", { ascending: false }).limit(2000);
  const items = keepVerified(data ?? [], await unverifiedKeys(supabase, [p.id]), p.id).map((r) => ({
    id: r.id, source: r.source, kind: r.kind, title: r.title, detail: r.detail,
    payload: (r.payload ?? {}) as Record<string, unknown>, occurredAt: r.occurred_at,
  }));
  const series = dailySeries(items, now, STATS_DAYS, tz);
  const per = buildSourceStats(items, now, tz);
  const streak = dayStreak(items.map((i) => dayKey(i.occurredAt, tz)), now, tz);
  const best = series.reduce((a, b) => (b.count > a.count ? b : a), series[0]);

  return (
    <>
      <div className="mt-6 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/u/${p.handle}`} className="text-sm text-[var(--muted)] underline-offset-4 hover:underline">← @{p.handle}</Link>
          <h1 className="truncate text-3xl font-semibold tracking-tight">{p.display_name}&apos;s stats</h1>
        </div>
      </div>

      <section className="rise mt-6 grid grid-cols-3 gap-3 text-center">
        {[
          { v: items.length, l: `Taps · ${STATS_DAYS}d` },
          { v: `${streak}🔥`, l: "Day streak" },
          { v: best?.count ? best.count : 0, l: "Best day" },
        ].map((t) => (
          <div key={t.l} className={`${card} !p-4`}>
            <div className="text-2xl font-extrabold text-[var(--brand-text)]">{t.v}</div>
            <div className="text-xs text-[var(--muted)]">{t.l}</div>
          </div>
        ))}
      </section>

      <section className={`${card} rise mt-4`} style={{ animationDelay: "100ms" }}>
        <div className="eyebrow mb-3">Activity, last {STATS_DAYS} days</div>
        <Bars values={series.map((d) => d.count)} labels={series.map((d) => d.day)} />
      </section>

      {per.length === 0 && (
        <div className={`${card} mt-4 text-center`}>
          <div className="text-3xl" aria-hidden>📊</div>
          <p className="mt-2 font-display text-lg font-bold">Stats appear as taps come in</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {relation.state === "self"
              ? `Nothing in the last ${STATS_DAYS} days yet. Link an app and do something you enjoy, and your stats fill in on their own.`
              : `Nothing shared in the last ${STATS_DAYS} days.`}
          </p>
          {relation.state === "self" && (
            <Link href="/account" className="mt-4 inline-flex h-11 items-center rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-ink)]">Link an app</Link>
          )}
        </div>
      )}
      {per.map((s, idx) => {
        const name = getProvider(s.source)?.name ?? s.source;
        const accent = getProvider(s.source)?.accent ?? "var(--brand)";
        return (
          <section key={s.source} className={`${card} rise relative mt-4 overflow-hidden`} style={{ animationDelay: `${180 + idx * 70}ms` }}>
            <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: accent }} />
            <div className="flex items-center justify-between">
              <h2 className="font-semibold"><ProviderIcon source={s.source} className="size-5" /> {name}</h2>
              <span className="text-xs text-[var(--muted)]">{s.total} {s.unit ?? "items"}{s.streak > 1 ? ` · ${s.streak}-day streak 🔥` : ""}</span>
            </div>
            {s.facts.length > 0 && (
              <dl className="mt-3 grid grid-cols-3 gap-2">
                {s.facts.map((f) => (
                  <div key={f.label} className="rounded-xl bg-[var(--surface-2)] p-3">
                    <dd className="truncate text-lg font-bold">{f.value}</dd>
                    <dt className="truncate text-xs text-[var(--muted)]">{f.label}</dt>
                  </div>
                ))}
              </dl>
            )}
            {s.record && (
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-[var(--surface-2)]" title={`${s.record.wins}W ${s.record.losses}L ${s.record.draws}D`}>
                <span style={{ width: `${(s.record.wins / Math.max(1, s.record.wins + s.record.losses + s.record.draws)) * 100}%`, background: "var(--brand)" }} />
                <span className="opacity-40" style={{ width: `${(s.record.draws / Math.max(1, s.record.wins + s.record.losses + s.record.draws)) * 100}%`, background: "var(--brand)" }} />
              </div>
            )}
            {s.ratingTrend && s.ratingTrend.length > 1 && <div className="mt-3"><Line values={s.ratingTrend} /></div>}
            {[s.topA, s.topB].map((list, i) =>
              list && list.length > 0 ? (
                <ol key={i} className="mt-3 space-y-1 text-sm">
                  {list.map((r, n) => (
                    <li key={r.name + n} className="flex items-center gap-2">
                      <span className="w-4 text-xs text-[var(--muted)]">{n + 1}</span>
                      <span className="min-w-0 flex-1 truncate">{r.name}{r.sub ? <span className="text-[var(--muted)]"> · {r.sub}</span> : null}</span>
                      {r.count > 1 && <span className="text-xs font-semibold text-[var(--brand-text)]">×{r.count}</span>}
                    </li>
                  ))}
                </ol>
              ) : null,
            )}
          </section>
        );
      })}
    </>
  );
}
