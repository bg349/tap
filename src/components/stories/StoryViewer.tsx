"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Story } from "@/lib/feed/stories";
import { Avatar } from "@/components/Avatar";

const SLIDE_MS = 5000;

export function StoryViewer({
  stories,
  start,
  onSeen,
  onClose,
}: {
  stories: Story[];
  start: number;
  onSeen: (s: Story) => void;
  onClose: () => void;
}) {
  const [si, setSi] = useState(start);
  const [pi, setPi] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [dragY, setDragY] = useState(0);
  const story = stories[si];
  const slide = story.slides[pi];
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const holding = useRef(false);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const seenRef = useRef(onSeen);
  useEffect(() => { seenRef.current = onSeen; });
  useEffect(() => { seenRef.current(story); }, [story]);

  const next = useCallback(() => {
    setProgress(0);
    if (pi < story.slides.length - 1) setPi(pi + 1);
    else if (si < stories.length - 1) { setSi(si + 1); setPi(0); }
    else onClose();
  }, [pi, si, story, stories.length, onClose]);
  const prev = useCallback(() => {
    setProgress(0);
    if (pi > 0) setPi(pi - 1);
    else if (si > 0) { setSi(si - 1); setPi(0); }
  }, [pi, si]);

  // Auto-advance (skipped for reduced motion: viewers tap through).
  useEffect(() => {
    if (paused || reduced) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const p = progress + (now - last) / SLIDE_MS;
      if (p >= 1) { next(); return; }
      setProgress(p);
      raf = requestAnimationFrame(tick);
    };
    // Re-anchor on each effect run so pausing doesn't skip time.
    raf = requestAnimationFrame((n) => { last = n; raf = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, reduced, si, pi, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${story.name}'s daily recap`}
      className="story-overlay fixed inset-0 z-[100] flex select-none items-center justify-center bg-black/90 backdrop-blur-sm"
      style={{ opacity: dragY ? Math.max(0.4, 1 - dragY / 400) : undefined }}
    >
      <div
        className="story-card relative flex h-full w-full max-w-md flex-col overflow-hidden bg-gradient-to-b from-[#2a1410] via-[#1a0f12] to-[#0f0e12] text-white sm:h-[min(100%,820px)] sm:rounded-3xl"
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined, touchAction: "none" }}
        onPointerDown={(e) => {
          down.current = { x: e.clientX, y: e.clientY, t: Date.now() };
          holding.current = false;
          setPaused(true);
        }}
        onPointerMove={(e) => {
          if (!down.current) return;
          const dy = e.clientY - down.current.y;
          if (dy > 8) setDragY(dy);
        }}
        onPointerUp={(e) => {
          const d = down.current;
          down.current = null;
          setPaused(false);
          if (!d) return;
          const dy = e.clientY - d.y;
          setDragY(0);
          if (dy > 100) return onClose();
          if (Date.now() - d.t > 250 || Math.abs(dy) > 12) return; // a hold or a drag, not a tap
          const w = (e.currentTarget as HTMLElement).getBoundingClientRect();
          if (e.clientX - w.left < w.width / 3) prev();
          else next();
        }}
        onPointerCancel={() => { down.current = null; setPaused(false); setDragY(0); }}
      >
        <div className="flex gap-1 px-3 pt-3" aria-hidden>
          {story.slides.map((s, i) => (
            <span key={s.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/25">
              <span
                className="block h-full bg-white"
                style={{ width: `${i < pi ? 100 : i === pi ? (reduced ? 100 : progress * 100) : 0}%` }}
              />
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2.5 px-3 pt-3">
          <Link href={story.userId === "__me__" ? "/profile" : `/u/${encodeURIComponent(story.handle)}`} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} className="flex min-w-0 items-center gap-2.5" onClick={onClose}>
            <Avatar name={story.name} src={story.avatarUrl} size={36} />
            <span className="truncate text-sm font-semibold">{story.name}</span>
          </Link>
          <span className="text-xs text-white/60">Today</span>
          <button
            type="button"
            aria-label="Close"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={onClose}
            className="ml-auto flex size-9 items-center justify-center rounded-full text-xl text-white/80 hover:bg-white/10"
          >
            ×
          </button>
        </div>
        <div key={`${si}-${pi}`} className="story-slide flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
          <span className="text-6xl" aria-hidden>{slide.emoji}</span>
          <span className="text-xs font-semibold tracking-[0.2em] text-[var(--brand)] uppercase">{slide.label}</span>
          <span className="text-5xl leading-tight font-bold tracking-tight">{slide.big}</span>
          {slide.sub && <span className="text-lg text-white/70">{slide.sub}</span>}
          {slide.lines && slide.lines.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1.5 text-base text-white/85">
              {slide.lines.map((l) => (<li key={l} className="truncate">{l}</li>))}
            </ul>
          )}
        </div>
        <p className="px-4 pb-5 text-center text-[11px] text-white/40">Tap to continue · hold to pause · swipe down to close</p>
      </div>
    </div>
  );
}
