import type { FeedPost } from "@/lib/feed/queries";
import { tidy } from "@/lib/feed/group";

const artOf = (p: FeedPost): string | null => {
  const pl = (p.payload ?? {}) as Record<string, unknown>;
  const v = pl.imageUrl ?? pl.poster ?? pl.image;
  return typeof v === "string" && v.startsWith("http") ? v : null;
};
const POSTER = new Set(["letterboxd"]);
const MAX_COVERS = 6;

/** Art tile with a tinted fallback so a missing/slow image never shifts the layout. */
function Tile({ src, label, w, h, accent, className = "" }: { src: string | null; label: string; w: number; h: number; accent: string; className?: string }) {
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden rounded-lg bg-[var(--surface-3,var(--surface))] ${className}`}
      style={{ width: w, height: h, background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 55%, #000), color-mix(in srgb, ${accent} 20%, #000))` }}
    >
      <span aria-hidden className="absolute inset-0 grid place-items-center text-sm font-bold text-white/70">{(label ?? "").trim().charAt(0).toUpperCase()}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" width={w} height={h} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />}
    </span>
  );
}

/** Rich body for a collapsed group: art strip + "+N", mini rows, or result pips. Falls back to the text summary. */
export function GroupVisual({ posts, detail, accent }: { posts: FeedPost[]; detail: string; accent: string }) {
  const source = posts[0].source;
  const isChess = source === "chesscom" || source === "lichess";

  if (isChess) {
    const games = [...posts].reverse().filter((p) => p.kind === "game");
    if (games.length) {
      const pip = (o: unknown) => (o === "win" ? ["bg-emerald-500/90", "W"] : o === "loss" ? ["bg-rose-500/90", "L"] : ["bg-zinc-500/80", "½"]);
      return (
        <div className="mt-3 rounded-2xl bg-[var(--surface-2)] px-4 py-3">
          <div className="flex flex-wrap gap-1.5" aria-hidden>
            {games.slice(-14).map((g) => {
              const [c, l] = pip(g.payload?.outcome);
              return <span key={g.id} className={`grid size-7 place-items-center rounded-lg text-xs font-bold text-white ${c}`}>{l}</span>;
            })}
          </div>
          <p className="mt-2 line-clamp-2 text-sm text-[var(--muted)]">{detail}</p>
        </div>
      );
    }
  }

  // Unique art, newest first.
  const seen = new Set<string>();
  const arts = posts.filter((p) => {
    const a = artOf(p);
    if (!a || seen.has(a)) return false;
    seen.add(a);
    return true;
  });
  if (!arts.length) return <p className="mt-3 line-clamp-2 rounded-2xl bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--muted)]">{detail}</p>;

  const poster = POSTER.has(source);
  const [w, h] = poster ? [46, 68] : [60, 60];
  const shown = arts.slice(0, MAX_COVERS);
  const more = Math.max(0, posts.length - shown.length);
  const rows = posts.slice(0, 2);
  const hero = artOf(posts[0]);

  return (
    <div className="relative mt-3 overflow-hidden rounded-2xl bg-[var(--surface-2)]">
      {hero && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={hero} alt="" aria-hidden loading="lazy" decoding="async" referrerPolicy="no-referrer" className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-25 blur-2xl" />
      )}
      <div className="relative p-3">
        <div className="flex items-center" style={{ minHeight: h }}>
          <div className="flex items-center">
            {shown.map((p, i) => (
              <Tile key={p.id} src={artOf(p)} label={p.title} w={w} h={h} accent={accent} className={`ring-2 ring-[var(--surface-2)] shadow-lg ${i ? "-ml-4" : ""}`} />
            ))}
          </div>
          {more > 0 && (
            <span className="ml-2 rounded-full bg-black/35 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm">+{more} more</span>
          )}
        </div>
        <ul className="mt-3 space-y-1.5">
          {rows.map((p) => (
            <li key={p.id} className="flex items-center gap-2.5">
              <Tile src={artOf(p)} label={p.title} w={32} h={poster ? 44 : 32} accent={accent} className="!rounded-md" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-medium">{tidy(p.title ?? "", 40)}</p>
                {p.detail && <p className="truncate text-xs text-[var(--muted)]">{String(p.detail).split(" · ")[0]}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
