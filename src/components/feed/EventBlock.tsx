/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from "react";

export interface EventBlockProps {
  /** Service accent colour; tints the card, the fallback tile and the live equalizer. */
  accent: string;
  /** Cover / poster / game icon. Falls back to the accent tile with `icon`. */
  art?: string | null;
  /** Tall 2:3 art (film posters). */
  poster?: boolean;
  /** Wide 16:9 art (video thumbnails). */
  wide?: boolean;
  /** Glyph shown on the accent tile when there is no art. */
  icon?: ReactNode;
  /** Replaces the art/icon tile entirely (e.g. chess result tile). */
  tile?: ReactNode;
  title: ReactNode;
  /** Hover/alt text for the art. Defaults to `title` when that is plain text. */
  artTitle?: string;
  sub?: ReactNode;
  /** Extra line(s) under the sub text, e.g. a review snippet. */
  extra?: ReactNode;
  /** Right-aligned content (rating, play button...). */
  trailing?: ReactNode;
  /** Small caps label above the title, e.g. "Playing now". */
  eyebrow?: ReactNode;
  live?: boolean;
  href?: string;
}

/** Equalizer bars (animation lives in globals.css). */
export function Equalizer({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`eq ${className}`}>
      <i /><i /><i /><i />
    </span>
  );
}

/** Art tile with an accent-tinted fallback, fixed size so images never shift the layout. */
export function ArtTile({ src, icon, accent, w, h, className = "", label }: { src?: string | null; icon?: ReactNode; accent: string; w: number; h: number; className?: string; label?: string }) {
  return (
    <span
      data-tip={label}
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-xl text-xl text-white shadow-lg ring-1 ring-white/10 ${className}`}
      style={{ width: w, height: h, background: `linear-gradient(145deg, color-mix(in srgb, ${accent} 85%, #fff), color-mix(in srgb, ${accent} 55%, #000))` } as CSSProperties}
    >
      <span aria-hidden className="font-bold drop-shadow">{icon}</span>
      {src && <img src={src} alt="" width={w} height={h} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />}
    </span>
  );
}

/**
 * The one shape every feed activity takes: tinted shell, art tile, bold title,
 * muted sub line, optional live equalizer and trailing slot. Providers render this
 * instead of hand-rolling their own row.
 */
export function EventBlock({ accent, art, poster, icon, tile, title, artTitle, sub, extra, trailing, eyebrow, live, href, wide }: EventBlockProps) {
  const [w, h] = poster ? [52, 78] : wide ? [96, 54] : [60, 60];
  const body = (
    <div
      className="event-block relative isolate flex items-center gap-3.5 overflow-hidden rounded-[18px] p-3 ring-1 ring-[var(--border)]"
      style={{ background: `linear-gradient(120deg, color-mix(in srgb, ${accent} 20%, var(--surface-2)), var(--surface-2) 75%)` }}
    >
      {art && <img src={art} alt="" aria-hidden loading="lazy" decoding="async" referrerPolicy="no-referrer" className="pointer-events-none absolute inset-0 -z-10 size-full scale-150 object-cover opacity-25 blur-3xl saturate-150" />}
      {tile ?? <ArtTile src={art} icon={icon} accent={accent} w={w} h={h} label={artTitle ?? (typeof title === "string" ? title : undefined)} />}
      <div className="min-w-0 flex-1 leading-tight">
        {(eyebrow || live) && (
          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: `color-mix(in srgb, ${accent} 68%, var(--fg))` }}>
            {live && <Equalizer />}
            {eyebrow}
          </p>
        )}
        <p className="line-clamp-2 text-[15px] font-bold leading-snug [overflow-wrap:anywhere]">{title}</p>
        {sub && <p className="mt-0.5 truncate text-[13px] text-[var(--muted)]">{sub}</p>}
        {extra}
      </div>
      {trailing}
    </div>
  );
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="block rounded-[18px] transition-transform duration-200 hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]">{body}</a>
  ) : (
    body
  );
}
