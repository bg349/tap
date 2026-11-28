"use client";

import { sameTrack, usePlayer, type Track } from "./PlayerProvider";

/** Small round play/pause button for a track. Plays a 30s preview on tap; renders nothing without a title. */
export function PlayButton({ track, size = 32, className = "" }: { track: Track; size?: number; className?: string }) {
  const p = usePlayer();
  if (!p || !track.title) return null;
  const mine = sameTrack(p.track, track);
  const playing = mine && p.status === "playing";
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); p.play(track); }}
      aria-label={playing ? `Pause ${track.title}` : `Play 30 second preview of ${track.title}`}
      title={playing ? "Pause" : "Play 30s preview"}
      style={{ width: size, height: size }}
      className={`grid shrink-0 place-items-center rounded-full bg-[var(--fg)] text-[11px] text-[var(--bg)] transition-transform hover:scale-105 ${className}`}
    >
      {mine && p.status === "loading" ? "…" : playing ? "❚❚" : "▶"}
    </button>
  );
}
