import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { card } from "@/components/ui";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Stats · Tap", robots: { index: false, follow: false } };

type Day = { day: string; n: number };
type Stats = {
  users: number; onboarded: number; new_24h: number; new_7d: number;
  signups_by_day: Day[]; active_by_day: Day[];
  dau: number; wau: number; mau: number; signed_in_24h: number; signed_in_7d: number;
  apps: { source: string; n: number }[];
  connections: number; items_total: number; items_24h: number;
  friendships: number; friend_pending: number; reactions: number; comments: number;
  reports_open: number; push_subs: number; push_users: number;
  recent_users: { handle: string; name: string; at: string }[];
};

export default function StatsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-8 sm:py-14">
      <header className="flex items-center justify-between">
        <Logo />
      </header>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">Site stats</h1>
      <p className="mt-1 text-sm opacity-60">Private. Only you can see this page.</p>
      <Suspense fallback={<div className={`${card} mt-6 h-64 animate-pulse`} />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const user = await getUser();
  if (!user) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_stats");
  if (error || !data) notFound();
  const s = data as Stats;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "0%");
  const maxApp = Math.max(1, ...s.apps.map((a) => a.n));

  return (
    <div className="mt-6 space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Total users" value={s.users} sub={`${pct(s.onboarded, s.users)} finished setup`} />
        <Tile label="New today" value={s.new_24h} sub={`${s.new_7d} this week`} />
        <Tile label="Active today" value={s.dau} sub="had new activity" />
        <Tile label="Active 7 days" value={s.wau} sub={`${s.mau} in 30 days`} />
        <Tile label="Signed in today" value={s.signed_in_24h} sub={`${s.signed_in_7d} this week`} />
        <Tile label="Linked apps" value={s.connections} sub={`${s.apps.length} kinds`} />
        <Tile label="Friendships" value={s.friendships} sub={`${s.friend_pending} pending`} />
        <Tile label="Push on" value={s.push_users} sub={`${s.push_subs} devices`} />
      </div>

      <Section title="Signups, last 30 days"><Bars days={s.signups_by_day} /></Section>
      <Section title="Sign-ins by day (last login per person)"><Bars days={s.active_by_day} /></Section>

      <Section title="Linked apps">
        <ul className="space-y-2">
          {s.apps.map((a) => (
            <li key={a.source} className="flex items-center gap-3 text-sm">
              <span className="w-24 shrink-0 truncate capitalize">{a.source}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-current/10">
                <span className="block h-full rounded-full bg-current opacity-70" style={{ width: `${(a.n / maxApp) * 100}%` }} />
              </span>
              <span className="w-8 text-right tabular-nums">{a.n}</span>
            </li>
          ))}
          {s.apps.length === 0 && <li className="text-sm opacity-60">None yet.</li>}
        </ul>
      </Section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Posts synced" value={s.items_total} sub={`${s.items_24h} today`} />
        <Tile label="Reactions" value={s.reactions} />
        <Tile label="Comments" value={s.comments} />
        <Tile label="Open reports" value={s.reports_open} sub={s.reports_open ? "needs a look" : "all clear"} />
      </div>

      <Section title="Newest people">
        <ul className="divide-y divide-current/10">
          {s.recent_users.map((u) => (
            <li key={u.handle} className="flex items-center justify-between py-2 text-sm">
              <span className="min-w-0 truncate">{u.name} <span className="opacity-50">@{u.handle}</span></span>
              <span className="shrink-0 pl-3 opacity-60">{new Date(u.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className={card}>
      <div className="text-xs opacity-60">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString("en-US")}</div>
      {sub && <div className="mt-0.5 text-xs opacity-50">{sub}</div>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={card}>
      <h2 className="mb-3 text-sm font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Bars({ days }: { days: Day[] }) {
  const max = Math.max(1, ...days.map((d) => d.n));
  const total = days.reduce((t, d) => t + d.n, 0);
  return (
    <div>
      <div className="flex h-24 items-end gap-[3px]" role="img" aria-label={`${total} total`}>
        {days.map((d) => (
          <div key={d.day} title={`${d.day}: ${d.n}`} className="flex-1 rounded-sm bg-current opacity-70" style={{ height: `${Math.max(d.n ? 6 : 2, (d.n / max) * 100)}%` }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] opacity-50">
        <span>{days[0]?.day.slice(5)}</span>
        <span>{total} total · peak {max}</span>
        <span>{days.at(-1)?.day.slice(5)}</span>
      </div>
    </div>
  );
}
