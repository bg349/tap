import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { card } from "@/components/ui";
import { createClient, getUser } from "@/lib/supabase/server";
import { closeReport } from "./actions";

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

type Named = { source?: string; handle?: string; emoji?: string; n: number };
type More = {
  items_by_day: Day[]; reactions_by_day: Day[]; items_by_source_7d: Named[]; top_posters_7d: Named[]; top_emojis: Named[];
  with_app: number; with_friend: number; paused_conns: number; verified_conns: number; failing_conns: number;
  sharing_paused: number; groups: number; notifications_7d: number; reports_total: number; retained: number; older_than_7d: number;
};

type ReportRow = { id: string; created_at: string; reason: string; details: string | null; reporter: string; reported: string; comment: string | null; open_against: number };

type FunnelData = {
  signed_up: number; onboarded: number; linked: number; verified: number; first_item: number; first_friend: number;
  linked_no_item: number; median_min_to_item: number | null; median_min_to_friend: number | null;
};

/** "12 min", "3 h", "2 days"; "none yet" when nobody has got there. */
function span(min: number | null) {
  if (min == null) return "none yet";
  if (min < 90) return `${min} min`;
  if (min < 60 * 36) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / 1440)} days`;
}

export default function StatsPage() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-8 sm:py-14">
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
  const { data: moreData } = await supabase.rpc("admin_stats_more");
  const m = (moreData ?? null) as More | null;
  // Needs pending-sql/admin_funnel.sql; the block stays hidden until it has been run.
  const { data: fData } = await supabase.rpc("admin_funnel");
  const f = (fData ?? null) as FunnelData | null;
  // Needs pending-sql/admin_reports.sql; until then only the count shows, with a hint.
  const { data: rData, error: rErr } = await supabase.rpc("admin_reports");
  const reports = rErr ? null : ((rData ?? []) as ReportRow[]);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "0%");
  const maxApp = Math.max(1, ...s.apps.map((a) => a.n));

  return (
    <div className="mt-6 space-y-6">
      <Reports reports={reports} openCount={s.reports_open} />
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

      {f && (
        <Section title="Sign-up funnel: where people stop">
          <Funnel steps={[["Signed up", f.signed_up], ["Finished setup", f.onboarded], ["Linked an app", f.linked], ["Verified an app", f.verified], ["Has a feed item", f.first_item], ["Has a friend", f.first_friend]]} />
          <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
            <div><div className="text-xs opacity-60">Sign-up to first feed item</div><div className="mt-1 text-lg font-semibold">{span(f.median_min_to_item)}</div><div className="text-xs opacity-50">typical</div></div>
            <div><div className="text-xs opacity-60">Sign-up to first friend</div><div className="mt-1 text-lg font-semibold">{span(f.median_min_to_friend)}</div><div className="text-xs opacity-50">typical</div></div>
            <div><div className="text-xs opacity-60">Linked, nothing in feed</div><div className="mt-1 text-lg font-semibold">{f.linked_no_item}</div><div className="text-xs opacity-50">{f.linked_no_item ? "stuck" : "none"}</div></div>
          </div>
        </Section>
      )}

      {m && (
        <>
          <Section title="How far people get">
            <Funnel steps={[["Signed up", s.users], ["Finished setup", s.onboarded], ["Linked an app", m.with_app], ["Has a friend", m.with_friend]]} />
          </Section>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Came back" value={m.retained} sub={`of ${m.older_than_7d} older than a week`} />
            <Tile label="Circles" value={m.groups} />
            <Tile label="Alerts, 7 days" value={m.notifications_7d} />
            <Tile label="Reports ever" value={m.reports_total} />
            <Tile label="Verified links" value={m.verified_conns} />
            <Tile label="Paused links" value={m.paused_conns} />
            <Tile label="Failing syncs" value={m.failing_conns} sub={m.failing_conns ? "worth a look" : "all healthy"} />
            <Tile label="Sharing paused" value={m.sharing_paused} sub="people" />
          </div>
          <Section title="Posts per day, last 30 days"><Bars days={m.items_by_day} /></Section>
          <Section title="Reactions per day, last 30 days"><Bars days={m.reactions_by_day} /></Section>
          <Section title="Busiest apps this week"><Rank rows={m.items_by_source_7d.map((r) => [r.source ?? "", r.n])} /></Section>
          <Section title="Top posters this week"><Rank rows={m.top_posters_7d.map((r) => [`@${r.handle}`, r.n])} /></Section>
          <Section title="Favourite reactions"><Rank rows={m.top_emojis.map((r) => [r.emoji ?? "", r.n])} /></Section>
        </>
      )}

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

function Rank({ rows }: { rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  if (!rows.length) return <p className="text-sm opacity-60">Nothing yet.</p>;
  return (
    <ul className="space-y-2">
      {rows.map(([k, n]) => (
        <li key={k} className="flex items-center gap-3 text-sm">
          <span className="w-24 shrink-0 truncate capitalize">{k}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-current/10">
            <span className="block h-full rounded-full bg-current opacity-70" style={{ width: `${(n / max) * 100}%` }} />
          </span>
          <span className="w-8 text-right tabular-nums">{n}</span>
        </li>
      ))}
    </ul>
  );
}

function Funnel({ steps }: { steps: [string, number][] }) {
  const top = Math.max(1, steps[0][1]);
  return (
    <ul className="space-y-2">
      {steps.map(([k, n]) => (
        <li key={k} className="flex items-center gap-3 text-sm">
          <span className="w-28 shrink-0">{k}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-current/10">
            <span className="block h-full rounded-full bg-current opacity-70" style={{ width: `${(n / top) * 100}%` }} />
          </span>
          <span className="w-16 text-right tabular-nums">{n} <span className="opacity-50">{Math.round((n / top) * 100)}%</span></span>
        </li>
      ))}
    </ul>
  );
}

const REASON_TEXT: Record<string, string> = { spam: "Spam", harassment: "Harassment", inappropriate: "Inappropriate", impersonation: "Impersonation", other: "Something else" };

/** Open reports with one-press "Handled" and "Ignore". Text from people is shown as plain text only. */
function Reports({ reports, openCount }: { reports: ReportRow[] | null; openCount: number }) {
  if (!reports) {
    return (
      <Section title={`Reports: ${openCount} open`}>
        <p className="text-sm opacity-70">
          {openCount ? "To read and close them here, run admin_reports.sql once in the Supabase SQL Editor. Until then, read them with select * from public.open_reports;" : "Nothing to look at."}
        </p>
      </Section>
    );
  }
  return (
    <Section title={`Reports: ${reports.length ? `${reports.length} open` : "all clear"}`}>
      {reports.length === 0 ? <p className="text-sm opacity-70">Nobody has reported anything that is still open.</p> : (
        <ul className="divide-y divide-current/10">
          {reports.map((r) => (
            <li key={r.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span><b>@{r.reported}</b> <span className="opacity-60">reported by @{r.reporter}</span></span>
                <span className="text-xs opacity-60">{REASON_TEXT[r.reason] ?? r.reason} · {new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}{r.open_against > 1 ? ` · ${r.open_against} open against them` : ""}</span>
              </div>
              {r.comment && <p className="mt-1 rounded-lg bg-current/5 px-3 py-2">&ldquo;{r.comment}&rdquo;</p>}
              {r.details && <p className="mt-1 opacity-80">{r.details}</p>}
              <form action={closeReport} className="mt-2 flex gap-2">
                <input type="hidden" name="id" value={r.id} />
                <button name="status" value="reviewed" className="h-9 rounded-full border border-current/20 px-4 text-xs font-medium">Handled</button>
                <button name="status" value="dismissed" className="h-9 rounded-full px-4 text-xs opacity-70">Ignore</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs opacity-60">To remove someone, delete their user in the Supabase dashboard (Authentication, Users).</p>
    </Section>
  );
}
