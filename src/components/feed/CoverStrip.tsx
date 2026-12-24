"use client";

import { useState } from "react";
import { DeleteItemButton } from "./DeleteItemButton";

export type StripItem = { id: string; src: string | null; title: string; artist: string; ago: string; rating?: string; review?: string };

/** Horizontally scrolling covers. Tap one to see its title/artist (touch has no hover) and, on your own posts, remove it. */
export function CoverStrip({ items, accent, w, h, canDelete }: { items: StripItem[]; accent: string; w: number; h: number; canDelete: boolean }) {
  const [sel, setSel] = useState<string | null>(null);
  const [bad, setBad] = useState<Set<string>>(new Set());
  // Covers that are missing or fail to load are left out instead of showing a broken placeholder.
  items = items.filter((i) => i.src && !bad.has(i.id));
  if (!items.length) return null;
  const cur = items.find((i) => i.id === sel) ?? null;
  return (
    <>
      <div
        className="no-scrollbar -mx-4 mt-3 flex snap-x scroll-pl-4 gap-2 overflow-x-auto px-4 pb-0.5"
        style={{ maskImage: "linear-gradient(90deg, #000 calc(100% - 28px), transparent)", WebkitMaskImage: "linear-gradient(90deg, #000 calc(100% - 28px), transparent)" }}
      >
        {items.map((p) => {
          const tip = `${p.title}${p.artist ? ` — ${p.artist}` : ""}`;
          return (
            <button key={p.id} type="button" onClick={() => setSel((s) => (s === p.id ? null : p.id))} aria-pressed={sel === p.id} aria-label={tip} className="block shrink-0 snap-start rounded-lg">
              <span
                data-tip={tip}
                className={`relative block overflow-hidden !rounded-lg shadow-md ring-1 ${sel === p.id ? "ring-2 ring-white" : "ring-white/10"}`}
                style={{ width: w, height: h, background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 55%, #000), color-mix(in srgb, ${accent} 20%, #000))` }}
              >
                <span aria-hidden className="absolute inset-0 grid place-items-center text-sm font-bold text-white/70">{p.title.trim().charAt(0).toUpperCase()}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.src && <img src={p.src} alt="" onError={() => setBad((b) => new Set(b).add(p.id))} width={w} height={h} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />}
              </span>
            </button>
          );
        })}
        <span aria-hidden className="w-6 shrink-0" />
      </div>
      {cur && (
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-black/35 px-3 py-1.5 text-white backdrop-blur-sm">
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">{cur.title}</p>
            <p className="truncate text-xs text-white/70">{cur.artist}{cur.artist && cur.ago ? " · " : ""}{cur.ago}</p>
            {cur.rating && <p className="mt-0.5 text-sm tracking-wide text-[#00e054]">{cur.rating}</p>}
            {cur.review && <p className="mt-1 text-sm italic text-white/85">“{cur.review}”</p>}
          </div>
          {canDelete && <DeleteItemButton itemId={cur.id} />}
        </div>
      )}
    </>
  );
}
