import type { FeedPost } from "@/lib/feed/queries";
import { tidy } from "@/lib/feed/group";
import { MUSIC_SOURCES } from "@/lib/feed/music";
import { robloxArt } from "@/lib/providers/roblox/art";
import { timeAgo } from "@/lib/feed/time";
import { CoverStrip } from "./CoverStrip";
import { DeleteItemButton } from "./DeleteItemButton";

const artOf = (p: FeedPost): string | null => {
  const pl = (p.payload ?? {}) as Record<string, unknown>;
  if (p.source === "roblox" && (p.kind === "played" || p.kind === "playing")) return robloxArt(pl);
  const v = pl.imageUrl ?? pl.poster ?? pl.image;
  return typeof v === "string" && v.startsWith("http") ? v : null;
};
const starStr = (r: unknown) => (typeof r === "number" && r > 0 ? "★".repeat(Math.floor(r)) + (r % 1 ? "½" : "") : undefined);
const reviewOf = (p: FeedPost) => {
  const v = (p.payload as Record<string, unknown> | null)?.review;
  return typeof v === "string" && v ? v : undefined;
};
const POSTER = new Set(["letterboxd"]);
const MAX_COVERS = 16;
const MUSIC = new Set(MUSIC_SOURCES);
const NOUN: Record<string, string> = { letterboxd: "films", roblox: "games", steam: "games", xbox: "games", reddit: "posts", github: "actions", strava: "activities" };
export const artistOf = (p: FeedPost) => String((p.payload as Record<string, unknown> | null)?.artist ?? p.detail ?? "").split(" · ")[0].trim();
const AVG_TRACK_MIN = 3.5;

/** Art tile with a tinted fallback so a missing/slow image never shifts the layout. */
export function Tile({ src, label, tip, w, h, accent, className = "" }: { src: string | null; label: string; tip?: string; w: number; h: number; accent: string; className?: string }) {
  return (
    <span
      data-tip={tip ?? label}
      role="img"
      aria-label={tip ?? label}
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
export function GroupVisual({ posts, detail, accent, live = false, isMe = false, now = 0 }: { posts: FeedPost[]; detail: string; accent: string; live?: boolean; isMe?: boolean; now?: number }) {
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

  // Unique art (newest first), excluding the hero, for the scroll strip.
  const hero = artOf(posts[0]);
  const seen = new Set<string>(hero ? [hero] : []);
  const isMusic = MUSIC.has(source);
  const rest = posts.slice(1).filter((p) => {
    if (isMusic) return true; // every track stays reachable, even with repeated art
    const a = artOf(p);
    if (!a || seen.has(a)) return false;
    seen.add(a);
    return true;
  });
  if (!hero && !rest.length) return <p className="mt-3 line-clamp-2 rounded-2xl bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--muted)]">{detail}</p>;

  const music = MUSIC.has(source);
  const poster = POSTER.has(source);
  const top = posts[0];
  const [hw, hh] = poster ? [72, 108] : [96, 96];
  const chips: string[] = [];
  if (music) {
    const counts = new Map<string, number>();
    for (const p of posts) {
      const a = artistOf(p);
      if (a) counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (ranked.length) chips.push(`${ranked.length} ${ranked.length === 1 ? "artist" : "artists"}`);
    if (ranked[0] && ranked[0][1] > 1) chips.push(`Top: ${tidy(ranked[0][0], 22)} ×${ranked[0][1]}`);
    const mins = Math.round(posts.length * AVG_TRACK_MIN);
    chips.push(`~${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`}`);
  } else {
    chips.push(`${posts.length} ${NOUN[source] ?? "items"}`);
  }
  const sub = music ? artistOf(top) : String(top.detail ?? "").split(" · ")[0];

  return (
    <div className="relative isolate mt-3 overflow-hidden rounded-2xl bg-[var(--surface-2)]">
      {hero && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={hero} alt="" aria-hidden loading="lazy" decoding="async" referrerPolicy="no-referrer" className="pointer-events-none absolute inset-0 -z-10 size-full scale-150 object-cover opacity-70 blur-3xl saturate-150" />
      )}
      <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-black/25 via-black/35 to-black/60" />
      <div className="px-4 pb-3.5 pt-4">
        <div className="flex items-center gap-4">
          <Tile src={hero} label={top.title} tip={`${top.title}${artistOf(top) ? ` — ${artistOf(top)}` : ""}`} w={hw} h={hh} accent={accent} className="!rounded-xl shadow-2xl ring-1 ring-white/15" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/70">
              {live && (
                <span aria-hidden className="eq"><i /><i /><i /><i /></span>
              )}
              {live ? (music ? "Playing now" : "Live now") : "Latest"}
            </p>
            <p className="mt-1 line-clamp-2 text-lg font-bold leading-snug text-white">{tidy(top.title ?? "", 60)}</p>
            {sub && <p className="mt-0.5 truncate text-sm text-white/70">{sub}</p>}
            {poster && starStr(top.payload?.rating) && <p className="mt-0.5 text-sm tracking-wide text-[#00e054]">{starStr(top.payload?.rating)}</p>}
          </div>
          {music && isMe && <DeleteItemButton itemId={top.id} />}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <span key={c} className="rounded-full bg-black/35 px-2.5 py-1 text-xs font-medium text-white/90 backdrop-blur-sm">{c}</span>
          ))}
        </div>
        {poster && reviewOf(top) && <p className="mt-3 line-clamp-4 text-sm italic text-white/85">“{reviewOf(top)}”</p>}
        {rest.length > 0 && (
          <CoverStrip
            items={(music ? rest : rest.slice(0, MAX_COVERS)).map((p) => ({ id: p.id, src: artOf(p), title: p.title ?? "", artist: artistOf(p), ago: now ? timeAgo(p.occurredAt, now) : "", rating: poster ? starStr(p.payload?.rating) : undefined, review: poster ? reviewOf(p) : undefined }))}
            accent={accent}
            w={poster ? 44 : 56}
            h={poster ? 66 : 56}
            canDelete={isMe}
          />
        )}
      </div>
    </div>
  );
}
