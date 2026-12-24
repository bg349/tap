"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";

const TONES = [
  ["#ff9a3c", "#ff4a2b"], ["#ff5a8a", "#c42bd0"], ["#7c5cff", "#3b82ff"],
  ["#14b8a6", "#2563eb"], ["#f59e0b", "#ef4444"], ["#ec4899", "#f97316"],
];
function tone(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

function initials(name: string) {
  // Letters and digits only, so "Léo 🎧" gives "L" and not "L🎧".
  const words = name.trim().split(/\s+/).map((w) => [...w].filter((c) => /[\p{L}\p{N}]/u.test(c))).filter((w) => w.length);
  if (!words.length) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/**
 * The one avatar used across the whole site: the person's uploaded photo (profiles.avatar_url)
 * cropped to a circle, or their initials on an orange tile when there is none or it fails to load.
 * `size` is in px; `className` can add layout classes (it should not change the size).
 */
export function Avatar({
  name,
  src,
  size = 40,
  className = "",
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const img = useRef<HTMLImageElement>(null);
  // A photo that failed before this component hydrated never fires onError here, so check once on mount.
  useEffect(() => {
    const el = img.current;
    if (src && el && el.complete && el.naturalWidth === 0) setFailed(src);
  }, [src]);
  const box = { width: size, height: size, minWidth: size } as const;
  if (src && failed !== src) {
    return (
      <img
        ref={img}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailed(src)}
        className={`aspect-square shrink-0 rounded-full bg-[var(--surface-2)] object-cover ${className}`}
        style={box}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      data-initials={initials(name)}
      className={`font-display inline-grid after:content-[attr(data-initials)] aspect-square shrink-0 place-items-center rounded-full leading-none font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] select-none ${className}`}
      style={{ ...box, fontSize: Math.max(10, Math.round(size * 0.4)), background: `linear-gradient(140deg, ${tone(name)[0]}, ${tone(name)[1]})` }}
    />
  );
}
