import Link from "next/link";
import { modeBreakdown, mostPlayedLine, type Recap as RecapData, type RecapRange } from "@/lib/feed/recap";
import { RecapShare, type ShareData } from "./RecapShare";

function Tile({ big, small, i }: { big: string; small: string; i: number }) {
  return (
    <div className="rise rounded-2xl bg-white/15 p-4 backdrop-blur-sm" style={{ animationDelay: `${120 + i * 80}ms` }}>
      <div className="truncate text-2xl font-extrabold tracking-tight">{big}</div>
      <div className="mt-0.5 truncate text-xs font-medium opacity-90">{small}</div>
    </div>
  );
}

export function RecapCard({ recap, range, handle, name, isSelf }: { recap: RecapData; range: RecapRange; handle: string; name: string; isSelf?: boolean }) {
  const label = range === "week" ? "This week" : "This month";
  const tiles: { big: string; small: string }[] = [];
  if (recap.songs) tiles.push({ big: `${recap.songs} songs`, small: mostPlayedLine(recap, "Scrobbled") });
  if (recap.topTracks[0]) tiles.push({ big: recap.topTracks[0].name, small: `Top track${recap.topTracks[0].sub ? ` · ${recap.topTracks[0].sub}` : ""}` });
  if (recap.chess) {
    const c = recap.chess;
    tiles.push({ big: `${c.wins}W ${c.losses}L${c.draws ? ` ${c.draws}D` : ""}`, small: `${c.games} chess games${c.modes.length ? ` · ${modeBreakdown(c.modes)}` : ""}` });
  }
  if (recap.films.count) tiles.push({ big: `${recap.films.count} film${recap.films.count > 1 ? "s" : ""}`, small: recap.films.titles[0] ?? "Watched" });
  if (recap.reddit) tiles.push({ big: `${recap.reddit.posts + recap.reddit.comments} on Reddit`, small: `${recap.reddit.posts} posts · ${recap.reddit.comments} comments` });
  if (recap.duolingo?.streak) tiles.push({ big: `${recap.duolingo.streak}-day streak`, small: "Duolingo" });
  if (!tiles.length) tiles.push({ big: `${recap.total} ${recap.total === 1 ? "tap" : "taps"}`, small: `${recap.activeDays} active ${recap.activeDays === 1 ? "day" : "days"}` });

  const share: ShareData = { name, handle, label, lines: tiles };

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="eyebrow whitespace-nowrap">TapCap</h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href={`/u/${handle}/stats`} className="whitespace-nowrap rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--fg)]">Stats</Link>
          {isSelf && <Link href="/tapcap" className="hit whitespace-nowrap rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--fg)]">Your TapCap</Link>}
          <Link href={`/u/${handle}/tapcaps`} className="hit whitespace-nowrap rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--fg)]">Past TapCaps</Link>
        </div>
        <div className="ml-auto flex items-center gap-1 rounded-full border border-[var(--border)] p-0.5 text-xs font-medium">
          {(["week", "month"] as const).map((r) => (
            <Link
              key={r}
              href={`?range=${r}`}
              scroll={false}
              className={`hit rounded-full px-3 py-1 transition-colors ${range === r ? "bg-[var(--brand)] text-[var(--brand-ink)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
            >
              {r === "week" ? "Week" : "Month"}
            </Link>
          ))}
        </div>
      </div>
      <div
        key={range}
        className="rise relative mt-3 overflow-hidden rounded-3xl p-5 text-white shadow-[var(--shadow)] sm:p-6"
        style={{ background: "linear-gradient(135deg, #ff7a45, #ff4a2b)" }}
      >
        <span aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/15" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold tracking-widest uppercase opacity-90">{label}</div>
            <div className="mt-1 text-xl font-extrabold tracking-tight">
              {recap.total} {recap.total === 1 ? "tap" : "taps"} · {recap.activeDays} active day{recap.activeDays === 1 ? "" : "s"}
            </div>
          </div>
          {isSelf && recap.total > 0 && <RecapShare data={share} />}
        </div>
        {recap.total === 0 ? (
          <p className="relative mt-4 text-sm opacity-95">
            {isSelf
              ? `A quiet ${range === "week" ? "week" : "month"} so far. Whatever you do in your linked apps will show up here.`
              : `Nothing shared ${range === "week" ? "this week" : "this month"} yet.`}
            {isSelf && <> <Link href="/account" className="font-semibold underline underline-offset-4">Link another app</Link></>}
          </p>
        ) : (
          <div className="relative mt-4 grid grid-cols-2 gap-3">
            {tiles.slice(0, 6).map((t, i) => (
              <Tile key={t.small + i} big={t.big} small={t.small} i={i} />
            ))}
          </div>
        )}
        {recap.topArtists.length > 1 && (
          <div className="relative mt-4 text-xs opacity-95">
            <span className="font-semibold">Top artists:</span> {recap.topArtists.map((a) => `${a.name} (${a.count})`).join(" · ")}
          </div>
        )}
      </div>
    </section>
  );
}
