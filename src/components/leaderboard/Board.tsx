import Link from "next/link";
import { EmptyArt } from "@/components/EmptyArt";
import { Avatar } from "@/components/feed/Avatar";
import { card } from "@/components/ui";
import type { LbRow } from "@/lib/social/leaderboard";
import { ProviderIcon } from "@/components/ProviderIcon";

const MEDAL = ["🥇", "🥈", "🥉"];

export function Board({ rows, unit, emoji, source, friendCount }: { rows: LbRow[]; unit: string; emoji: string; source?: string; friendCount: number }) {
  const scored = rows.filter((r) => r.score > 0);
  const top = scored[0]?.score ?? 0;

  if (!scored.length) {
    return (
      <div className={`${card} rise mt-6 text-center`}>
        <EmptyArt glyph={source ? <ProviderIcon source={source} className="size-12" /> : emoji} dots={["🥇", "🔥", "⭐"]} />
        <p className="mt-2 font-display text-lg font-bold">Nobody on the board yet</p>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {friendCount ? "Nothing shared in this window. Try a longer range." : "It gets fun with friends. Invite one and the first scores will land here."}
        </p>
        <Link href={friendCount ? "/account" : "/invite"} className="mt-4 inline-block rounded-full bg-[var(--brand)] px-5 py-2 text-sm font-semibold text-[var(--brand-ink)]">
          {friendCount ? "Link more apps" : "Invite a friend"}
        </Link>
      </div>
    );
  }

  const leader = scored[0];
  return (
    <>
      <div
        className="rise relative mt-5 overflow-hidden rounded-3xl p-5 text-white shadow-[var(--shadow)]"
        style={{ background: "linear-gradient(135deg, #ff7a45, #ff4a2b)" }}
      >
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/15" />
        <div className="relative flex items-center gap-4">
          <Avatar name={leader.person.displayName} src={leader.person.avatarUrl} size={56} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-xs font-semibold tracking-widest uppercase opacity-90">Leading {source ? <ProviderIcon source={source} className="size-4" /> : emoji}</div>
            <div className="mt-0.5 truncate text-xl font-extrabold tracking-tight">{leader.isMe ? "You" : leader.person.displayName}</div>
            {leader.sub && <div className="mt-0.5 truncate text-xs opacity-90">{leader.sub}</div>}
          </div>
          <div className="max-w-[45%] shrink-0 text-right leading-none">
            <div className="text-3xl font-extrabold [overflow-wrap:anywhere]">{leader.score.toLocaleString()}</div>
            <div className="mt-1 text-[11px] font-medium opacity-90">{unit}</div>
          </div>
        </div>
      </div>

      <ol className="mt-4 flex flex-col gap-2">
        {rows.map((r, i) => {
          const rank = r.score > 0 ? i + 1 : null;
          return (
            <li
              key={r.person.id}
              className={`rise flex items-center gap-3 rounded-2xl border p-3 ${
                r.isMe ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_8%,var(--surface))]" : "border-[var(--border)] bg-[var(--surface)]"
              }`}
              style={{ animationDelay: `${Math.min(i, 10) * 50}ms` }}
            >
              <span className="w-8 shrink-0 text-center text-lg font-bold text-[var(--muted)]">
                {rank ? (rank <= 3 ? <span aria-label={`Rank ${rank}`}>{MEDAL[rank - 1]}</span> : rank) : "–"}
              </span>
              <Link href={`/u/${r.person.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={r.person.displayName} src={r.person.avatarUrl} />
                <span className="min-w-0 leading-tight">
                  <span className="block truncate font-semibold">
                    {r.person.displayName}
                    {r.isMe && <span className="ml-1.5 rounded-full bg-[var(--brand)] px-1.5 py-0.5 align-middle text-[10px] font-bold text-[var(--brand-ink)]">YOU</span>}
                  </span>
                  <span className="block truncate text-xs text-[var(--muted)]">{r.sub || `@${r.person.handle}`}</span>
                </span>
              </Link>
              <span className="max-w-[40%] shrink-0 text-right leading-none">
                <span className="block text-xl font-bold tabular-nums [overflow-wrap:anywhere]">{r.score.toLocaleString()}</span>
                <span className="mt-1 block text-[10px] text-[var(--muted)]">{unit}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {top > 0 && rows.length < 2 && (
        <p className="mt-4 text-center text-sm text-[var(--muted)]">
          It&apos;s lonely at the top. <Link href="/invite" className="font-medium text-[var(--fg)] underline underline-offset-4">Invite friends</Link> to compete.
        </p>
      )}
    </>
  );
}
