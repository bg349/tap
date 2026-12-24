import type { ReactNode } from "react";
import { Avatar } from "@/components/feed/Avatar";
import { getProvider } from "@/lib/providers/registry";
import { livelyColor } from "@/lib/profile/cover";
import type { Recap } from "@/lib/feed/recap";
import type { Streak } from "@/lib/feed/streaks";

type Stat = { value: string; label: string };

/** What someone is into right now, from synced activity only (the recap is already filtered by privacy). */
export function intoLine(r: Recap): string[] {
  const out: string[] = [];
  if (r.topArtists[0]) out.push(`Listening to ${r.topArtists[0].name}`);
  if (r.chess && r.chess.games > 0) out.push(`${r.chess.games} chess game${r.chess.games === 1 ? "" : "s"}${r.chess.bestRating ? `, best ${r.chess.bestRating}` : ""}`);
  if (r.films.count > 0) out.push(`${r.films.count} film${r.films.count === 1 ? "" : "s"} watched`);
  if (r.duolingo?.streak) out.push(`${r.duolingo.streak}-day Duolingo streak`);
  return out.slice(0, 3);
}

/** Header of a profile: cover tinted by the person's apps, avatar, name, bio, an "into" line and only the stats that are real. */
export function ProfileHero({
  name, handle, avatarUrl, bio, sources, streak, recap, rangeLabel, actions,
}: {
  name: string; handle: string; avatarUrl: string | null; bio: string | null;
  sources: string[]; streak?: Streak; recap: Recap | null; rangeLabel: string; actions: ReactNode;
}) {
  const good = sources.map((s) => getProvider(s)?.accent).filter((c): c is string => Boolean(c) && livelyColor(c!));
  // Always brand-tinted; a lively app colour replaces one side so the cover hints at what they use (never gray or near-black).
  const left = good[0] ?? "var(--brand)";
  const right = good.find((c) => c !== left) ?? (good[0] ? "var(--brand-3)" : "var(--brand-2)");
  const cover = `linear-gradient(to bottom, transparent 45%, var(--surface) 100%), radial-gradient(110% 170% at 0% 0%, ${left} 0%, transparent 62%), radial-gradient(110% 170% at 100% 0%, ${right} 0%, transparent 62%), var(--surface-2)`;
  const stats: Stat[] = [];
  if (streak && streak.current > 0) stats.push({ value: String(streak.current), label: "day streak" });
  if (streak && streak.longest > Math.max(1, streak.current)) stats.push({ value: String(streak.longest), label: "best streak" });
  if (recap && recap.total > 0) stats.push({ value: String(recap.total), label: `${recap.total === 1 ? "tap" : "taps"} ${rangeLabel}` });
  if (recap && recap.activeDays > 1) stats.push({ value: String(recap.activeDays), label: "active days" });
  const into = recap ? intoLine(recap) : [];
  return (
    <section className="mt-8 overflow-hidden rounded-[28px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)]">
      <div className="h-28 sm:h-32" style={{ background: cover }} aria-hidden />
      <div className="px-5 pb-5 sm:px-6">
        <div className="-mt-11 flex items-end justify-between gap-3">
          <div className="rounded-full border-4 border-[var(--surface)]"><Avatar name={name} src={avatarUrl} size={80} /></div>
          <div className="mb-1 flex items-center gap-2">{actions}</div>
        </div>
        <h1 className="mt-3 line-clamp-3 text-xl font-semibold tracking-tight sm:text-2xl [overflow-wrap:anywhere]">{name}</h1>
        <div className="truncate text-[var(--muted)]">@{handle}</div>
        {bio && <p className="mt-3 whitespace-pre-line [overflow-wrap:anywhere]">{bio}</p>}
        {into.length > 0 && (
          <p className="mt-3 text-sm text-[var(--muted)]">
            <span className="font-medium text-[var(--fg)]">Lately:</span> {into.join(" · ")}
          </p>
        )}
        {stats.length > 0 && (
          <dl className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
            {stats.map((s) => (
              <div key={s.label} className="rounded-2xl bg-[var(--surface-2)] px-3 py-2.5 text-center">
                <dd className="text-xl leading-none font-semibold tabular-nums">{s.value}</dd>
                <dt className="mt-1 text-[11px] text-[var(--muted)]">{s.label}</dt>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
