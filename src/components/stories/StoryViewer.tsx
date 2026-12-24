"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Slide, Story } from "@/lib/feed/stories";
import { Avatar } from "@/components/Avatar";
import { PlayButton } from "@/components/player/PlayButton";
import { usePlayer } from "@/components/player/PlayerProvider";
import { cardDataFromStory, saveTapcapCard } from "@/lib/tapcap/card";

// Your own TapCap can be saved/shared as a daily PNG card (story-sized 9:16). Friends' TapCaps never get the button.
const TAPCAP_SHARE_ENABLED = true;
import { toggleReaction } from "@/lib/social/actions";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { addComment } from "@/lib/social/comments";
import { ProviderIcon } from "@/components/ProviderIcon";

/** Quiet background song for a story, like Instagram. Plays the top song's 30s preview, loops softly, fades in and out. */
function useAnthem(anthem: { title: string; artist: string } | undefined, muted: boolean, hold: boolean) {
  const a = useRef<HTMLAudioElement | null>(null);
  const fade = useRef(0);
  const want = useRef({ muted, hold });
  const [ready, setReady] = useState(false);
  const TARGET = 0.22;
  const ramp = useCallback((to: number, done?: () => void) => {
    const el = a.current;
    if (!el) return;
    cancelAnimationFrame(fade.current);
    const from = el.volume;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 600);
      el.volume = Math.max(0, Math.min(1, from + (to - from) * p));
      if (p < 1) fade.current = requestAnimationFrame(step); else done?.();
    };
    fade.current = requestAnimationFrame(step);
  }, []);
  const key = anthem ? `${anthem.artist}\u0000${anthem.title}` : "";
  useEffect(() => {
    if (!anthem) return;
    let dead = false;
    const el = new Audio();
    a.current = el;
    el.loop = true; el.volume = 0;
    fetch(`/api/preview?artist=${encodeURIComponent(anthem.artist)}&title=${encodeURIComponent(anthem.title)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { url?: string | null } | null) => {
        if (dead || !j?.url) return;
        el.src = j.url;
        el.play().then(() => {
          if (dead) return;
          setReady(true);
          const w = want.current;
          if (!w.muted && !w.hold) ramp(TARGET); else el.pause();
        }).catch(() => {});
      })
      .catch(() => {});
    return () => { dead = true; setReady(false); cancelAnimationFrame(fade.current); el.pause(); el.removeAttribute("src"); el.load(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    want.current = { muted, hold };
    const el = a.current;
    if (!el || !ready) return;
    if (muted || hold) ramp(0, () => el.pause());
    else { void el.play().then(() => ramp(TARGET)).catch(() => {}); }
  }, [muted, hold, ready, ramp]);
  return ready;
}

const QUICK = ["🔥", "👏", "😮", "❤️", "😂"];

const SLIDE_MS = 5500;

/** Each app gets its own colour so a day reads like a reel of cards, not one repeated screen. */
const GRAD: Record<string, string> = {
  intro: "#ff6a1a,#ffb347",
  music: "#e8344e,#7b2ff7",
  chess: "#7fa650,#1f3d2b",
  film: "#00c46a,#0a4d68",
  reddit: "#ff4500,#7a1d00",
  duo: "#58cc02,#0b6b3a",
  streak: "#ff8a1f,#e02020",
  github: "#6e5bd6,#161b22",
  roblox: "#e2231a,#3a0d0d",
};
const THEME: Record<string, string> = {
  intro: "#ff6a1a",
  music: "#e8344e",
  chess: "#7fa650",
  film: "#00c46a",
  reddit: "#ff4500",
  duo: "#58cc02",
  streak: "#ff8a1f",
  github: "#8b7bf0",
  roblox: "#e2231a",
};

function Big({ text, reduced }: { text: string; reduced: boolean }) {
  const m = text.match(/^(\d+)(.*)$/);
  const target = m ? Number(m[1]) : 0;
  const unit = m ? m[2].trim() : "";
  const numRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = numRef.current;
    if (!el || reduced || !target) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 900);
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    el.textContent = "0";
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  if (!m) return <span className="font-display text-6xl leading-none font-extrabold tracking-tight">{text}</span>;
  return (
    <span className="font-display flex flex-wrap items-baseline gap-x-3 gap-y-1 leading-none font-extrabold tracking-tight" aria-label={text}>
      <span aria-hidden className="inline-block text-right text-[5.5rem] tabular-nums drop-shadow-[0_4px_30px_rgba(255,255,255,0.25)]" style={{ minWidth: `${String(target).length}ch`, fontVariantNumeric: "tabular-nums" }}>
        <span ref={numRef}>{target}</span>
      </span>
      <span aria-hidden className="text-3xl text-white/85">{unit}</span>
    </span>
  );
}

function Equalizer({ color }: { color: string }) {
  return (
    <div className="flex h-20 items-end gap-1.5" aria-hidden>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <span key={i} className="story-eq w-2.5 rounded-full" style={{ background: color, animationDelay: `${i * 0.13}s`, height: `${30 + ((i * 37) % 60)}%` }} />
      ))}
    </div>
  );
}

function MiniBoard({ net }: { net?: number }) {
  return (
    <div className="flex items-center gap-4" aria-hidden>
      <div className="relative size-28 overflow-hidden rounded-xl shadow-lg ring-2 ring-white/15" style={{ background: "repeating-conic-gradient(#b7c08a 0 25%, #4f6d3a 0 50%) 0 0 / 25% 25%" }}>
        <span className="absolute text-3xl" style={{ left: "52%", top: "14%" }}>♞</span>
        <span className="absolute text-3xl text-black/80" style={{ left: "13%", top: "52%" }}>♚</span>
      </div>
      {net ? (
        <span className={`font-display rounded-full px-4 py-2 text-2xl font-extrabold ${net > 0 ? "bg-emerald-400/20 text-emerald-300" : "bg-rose-400/20 text-rose-300"}`}>
          {net > 0 ? "▲" : "▼"} {Math.abs(net)}
        </span>
      ) : null}
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <div className="flex gap-1.5 text-4xl text-[#00e054] drop-shadow-[0_0_14px_#00e05488]" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={value >= n - 0.25 ? "" : value >= n - 0.75 ? "opacity-60" : "opacity-20"}>★</span>
      ))}
    </div>
  );
}

const SLIDE_SOURCE: Record<string, string> = { steam: "steam", xbox: "xbox", twitch: "twitch", anilist: "anilist", bluesky: "bluesky", mastodon: "mastodon", youtube: "youtube", hackernews: "hackernews", codeforces: "codeforces", hevy: "hevy", wordle: "wordle", music: "listenbrainz", chess: "chesscom", film: "letterboxd", reddit: "reddit", duo: "duolingo", github: "github", roblox: "roblox" };

function Visual({ slide, color }: { slide: Slide; color: string }) {
  switch (slide.id) {
    case "music": return (
      <div className="flex items-center gap-4" aria-hidden>
        <div className="story-float relative flex size-24 items-center justify-center rounded-2xl shadow-[0_12px_40px_-8px_#e8344e99] [--r:-4deg]" style={{ background: "linear-gradient(135deg,#e8344e,#7b2ff7)" }}>
          <span className="story-spin flex size-16 items-center justify-center rounded-full border-4 border-black/40 bg-black/70 text-xl text-white/80">♪</span>
        </div>
        <Equalizer color={color} />
      </div>
    );
    case "chess": return <MiniBoard net={slide.net} />;
    case "film": return slide.stars ? <Stars value={slide.stars} /> : null;
    case "streak": return <span className="story-flame text-8xl drop-shadow-[0_0_30px_#ff8a1faa]" aria-hidden>🔥</span>;
    case "intro": return (
      <div className="flex gap-2" aria-hidden>
        <span className="story-pulse size-3 rounded-full" style={{ background: color }} />
        <span className="story-pulse size-3 rounded-full [animation-delay:.3s]" style={{ background: color }} />
        <span className="story-pulse size-3 rounded-full [animation-delay:.6s]" style={{ background: color }} />
      </div>
    );
    default: return SLIDE_SOURCE[slide.id] ? <ProviderIcon source={SLIDE_SOURCE[slide.id]} className="size-20" /> : <span className="text-6xl" aria-hidden>{slide.emoji}</span>;
  }
}

export function StoryViewer({
  stories,
  start,
  onSeen,
  onClose,
  me,
}: {
  stories: Story[];
  start: number;
  me?: { name: string; handle: string };
  onSeen: (s: Story) => void;
  onClose: () => void;
}) {
  const [si, setSi] = useState(start);
  const [pi, setPi] = useState(0);
  const [dir, setDir] = useState<"up" | "down" | "left" | "right">("up");
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [kbd, setKbd] = useState(false); // a keyboard user is on a control inside: hold the timer so nothing moves under them
  const root = useRef<HTMLDivElement>(null);
  useDialogFocus(root, true, () => root.current);
  const [reduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [dragY, setDragY] = useState(0);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem("tap_story_muted") === "1"; } catch { return false; } });
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState<null | "busy" | "done">(null);
  // The list can change under an open viewer (a refresh drops a story); never index past the end.
  const rawStory = stories[Math.min(si, stories.length - 1)];
  // Calm mode (set on the account page) drops the streak slide so nothing nudges anyone to keep score.
  const story = useMemo(() => (document.documentElement.hasAttribute("data-calm") ? { ...rawStory, slides: rawStory.slides.filter((x) => x.id !== "streak") } : rawStory), [rawStory]);
  const slide = story.slides[Math.min(pi, story.slides.length - 1)];
  const anthem = story.slides.find((x) => x.anthem)?.anthem;
  const pv = usePlayer()?.status;
  // A tapped preview takes over: the background song fades out and returns when the preview ends or stops.
  const hasSong = useAnthem(anthem, muted, typing || pv === "playing" || pv === "loading");
  const color = THEME[slide.id] ?? THEME.intro;
  const down = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const seenRef = useRef(onSeen);
  useEffect(() => { seenRef.current = onSeen; });
  useEffect(() => { seenRef.current(story); }, [story]);

  const next = useCallback(() => {
    setProgress(0); setDir("up");
    if (pi < story.slides.length - 1) setPi(pi + 1);
    else if (si < stories.length - 1) { setSi(si + 1); setPi(0); }
    else onClose();
  }, [pi, si, story, stories.length, onClose]);
  const prev = useCallback(() => {
    setProgress(0); setDir("down");
    if (pi > 0) setPi(pi - 1);
    else if (si > 0) { setSi(si - 1); setPi(0); }
  }, [pi, si]);
  const jump = (i: number) => { setProgress(0); setDir(i > pi ? "up" : "down"); setPi(i); };

  // Auto-advance (skipped for reduced motion: viewers move on themselves).
  useEffect(() => {
    if (paused || hover || kbd || reduced) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const p = progress + (now - last) / SLIDE_MS;
      if (p >= 1) { next(); return; }
      setProgress(p);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame((n) => { last = n; raf = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, hover, kbd, reduced, si, pi, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      // Space, Enter and the arrows belong to a button or text box that has focus (typing a reply, pressing Next).
      const t = e.target as HTMLElement | null;
      if (t && t !== root.current && t.closest("input,textarea,select,button,a")) return;
      if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); next(); }
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onClose]);

  const n = story.slides.length;
  const fill = n > 1 ? ((pi + (reduced ? 0 : progress)) / (n - 1)) * 100 : 100;
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const href = `/u/${encodeURIComponent(story.handle)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${story.name}'s day reel`}
      ref={root}
      onFocus={(e) => setKbd(e.target !== e.currentTarget && e.target.matches(":focus-visible"))}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setKbd(false); }}
      className="story-overlay outline-none fixed inset-0 z-[100] flex select-none items-center justify-center bg-black/90 backdrop-blur-sm"
      style={{ opacity: dragY ? Math.max(0.4, 1 - dragY / 400) : undefined }}
    >
      <div
        className="story-card group/card relative flex cursor-pointer h-full w-full max-w-md flex-col overflow-hidden bg-[#0e0d12] text-white sm:h-[min(100%,820px)] sm:rounded-[2rem]"
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined, touchAction: "none" }}
        onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY, t: Date.now() }; setPaused(true); }}
        onPointerMove={(e) => {
          if (!down.current) return;
          const dy = e.clientY - down.current.y;
          // Pulling down on the first card is the "dismiss" gesture.
          setDragY(pi === 0 && si === start && dy > 8 ? dy : 0);
        }}
        onPointerUp={(e) => {
          const d = down.current;
          down.current = null;
          setPaused(false);
          setDragY(0);
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          // Tap and swipe do the same thing for every pointer: right tap / swipe left = forward, left tap / swipe right = back.
          // A tap is a short press with no drag; a long hold only pauses.
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
            if (Date.now() - d.t > 450) return;
            const r = e.currentTarget.getBoundingClientRect();
            return e.clientX - r.left < r.width / 3 ? prev() : next();
          }
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 50) return dx < 0 ? next() : prev();
          if (dy < -50) return next();
          if (dy > 50) return pi === 0 && si === start ? (dy > 100 ? onClose() : undefined) : prev();
        }}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }}
        onPointerLeave={() => setHover(false)}
        onPointerCancel={() => { down.current = null; setPaused(false); setDragY(0); }}
      >
        {/* Per-app glow and the orange Tap shape. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 transition-colors duration-500" style={{ background: `radial-gradient(110% 55% at 75% 25%, ${color}55, transparent 70%), linear-gradient(180deg, transparent 40%, ${(GRAD[slide.id] ?? GRAD.intro).split(",")[1]}44)` }} />
        <div aria-hidden className="story-grain pointer-events-none absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-72 rotate-12 rounded-[3rem] bg-[var(--brand)] opacity-20 blur-sm" />
        <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-16 size-56 -rotate-12 rounded-[2.5rem] border-[10px] border-[var(--brand)]/25" />

        <div aria-hidden className="relative mx-4 mt-3 h-1 overflow-hidden rounded-full bg-white/15">
          <span className="block h-full rounded-full" style={{ width: `${(reduced ? 1 : progress) * 100}%`, background: color }} />
        </div>
        <div className="relative flex items-center gap-2.5 px-4 pt-3">
          <Link href={href} onPointerDown={stop} onPointerUp={stop} onClick={onClose} className="flex min-w-0 items-center gap-2.5">
            <span className="rounded-2xl p-[2px]" style={{ background: color }}>
              <span className="block rounded-2xl border-2 border-[#0e0d12] overflow-hidden"><Avatar name={story.name} src={story.avatarUrl} size={34} /></span>
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="font-display truncate text-base font-bold">{story.name}</span>
              <span className="text-[11px] tracking-wide text-white/55 uppercase">{story.live ? "Today · live" : story.label ?? "TapCap · today"}{story.milestone ? ` ${story.milestone.emoji}` : ""}</span>
              {story.milestone && <span className="text-[11px] font-semibold text-white/80">{story.milestone.label}</span>}
            </span>
          </Link>
          {anthem && (
            <button type="button" aria-label={muted ? "Unmute background song" : "Mute background song"} title={hasSong || muted ? `${anthem.title} · ${anthem.artist}` : "Loading song…"} onPointerDown={stop} onPointerUp={stop} onClick={() => setMuted((m) => { const v = !m; try { localStorage.setItem("tap_story_muted", v ? "1" : "0"); } catch {} return v; })} className="ml-auto flex size-9 items-center justify-center rounded-full text-base text-white/80 hover:bg-white/10">{muted ? "🔇" : "🔊"}</button>
          )}
          {TAPCAP_SHARE_ENABLED && !story.live && story.userId === "__me__" && me?.handle && (
            <button type="button" aria-label="Save my TapCap as a picture" onPointerDown={stop} onPointerUp={stop} disabled={saving === "busy"} onClick={async () => { setSaving("busy"); const r = await saveTapcapCard(cardDataFromStory(story, me, story.day ?? new Date().toLocaleDateString("en-CA"))); setSaving(r === "failed" ? null : "done"); if (r !== "failed") setTimeout(() => setSaving(null), 1800); else setSaving(null); }} className={`${anthem ? "" : "ml-auto "}h-8 rounded-full bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--brand-ink)] disabled:opacity-60`}>{saving === "busy" ? "Making…" : saving === "done" ? "Saved ✓" : "Save PNG"}</button>
          )}
          <button type="button" aria-label="Close" onPointerDown={stop} onPointerUp={stop} onClick={onClose} className={`${anthem || (TAPCAP_SHARE_ENABLED && !story.live && story.userId === "__me__" && me?.handle) ? "" : "ml-auto "}flex size-9 items-center justify-center rounded-full text-xl text-white/80 hover:bg-white/10`}>×</button>
        </div>

        <div className="pointer-events-none absolute inset-y-0 right-3 left-3 z-10 hidden items-center justify-between opacity-0 transition-opacity group-hover/card:opacity-100 group-focus-within/card:opacity-100 sm:flex">
          <button type="button" aria-label="Previous" onPointerDown={stop} onPointerUp={stop} onClick={prev} className="pointer-events-auto flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/50 text-xl text-white backdrop-blur hover:bg-black/70">‹</button>
          <button type="button" aria-label="Next" onPointerDown={stop} onPointerUp={stop} onClick={next} className="pointer-events-auto flex size-9 cursor-pointer items-center justify-center rounded-full bg-black/50 text-xl text-white backdrop-blur hover:bg-black/70">›</button>
        </div>

        <div className="relative flex flex-1 gap-3 px-4 py-4">
          {/* Vertical timeline: the day as a line that fills as you move down it. */}
          <div className="relative flex w-9 shrink-0 flex-col items-center justify-between py-3" onPointerDown={stop} onPointerUp={stop}>
            <span aria-hidden className="absolute top-3 bottom-3 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-white/15" />
            <span aria-hidden className="absolute top-3 left-1/2 w-0.5 -translate-x-1/2 rounded-full transition-[height] duration-100" style={{ height: `calc((100% - 1.5rem) * ${fill / 100})`, background: color }} />
            {story.slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => jump(i)}
                aria-label={`${s.label}${i === pi ? " (current)" : ""}`}
                className="relative flex size-9 items-center justify-center rounded-xl text-base transition-transform"
                style={{
                  background: i <= pi ? (THEME[s.id] ?? color) : "#1c1a22",
                  boxShadow: i === pi ? `0 0 0 3px ${THEME[s.id] ?? color}55` : undefined,
                  transform: i === pi ? "scale(1.12)" : undefined,
                }}
              >
                {SLIDE_SOURCE[s.id] ? <ProviderIcon source={SLIDE_SOURCE[s.id]} className="size-5" /> : <span aria-hidden>{s.emoji}</span>}
              </button>
            ))}
          </div>

          <div key={`${si}-${pi}`} className={`story-slide story-from-${dir} relative flex flex-1 flex-col justify-center gap-4 overflow-hidden rounded-3xl border border-white/15 p-6 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]`} style={{ background: `linear-gradient(155deg, ${(GRAD[slide.id] ?? GRAD.intro).split(",")[0]}40, rgb(255 255 255 / 0.04) 55%)` }}>
            <span className="inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 font-display text-xs font-extrabold tracking-[0.2em] text-black uppercase" style={{ background: color }}>
              {slide.label}
            </span>
            <Visual slide={slide} color={color} />
            <Big key={`${si}-${pi}`} text={slide.big} reduced={reduced} />
            {slide.sub && <span className="font-display text-xl font-bold text-white/80">{slide.sub}</span>}
            {slide.breakdown && slide.breakdown.length > 0 && (
              <ul className="flex flex-col gap-2.5" aria-label="Breakdown by app">
                {slide.breakdown.map((b) => {
                  const max = slide.breakdown![0].n;
                  return (
                    <li key={b.key} className="flex items-center gap-3 text-sm font-medium">
                      {SLIDE_SOURCE[b.key] ? <ProviderIcon source={SLIDE_SOURCE[b.key]} className="size-8" /> : <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-black/30 text-base">{b.emoji}</span>}
                      <span className="w-20 shrink-0 truncate text-white/85">{b.label}</span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <span className="block h-full rounded-full" style={{ width: `${Math.max(8, (b.n / max) * 100)}%`, background: THEME[b.key] ?? color }} />
                      </span>
                      <span className="font-display w-7 shrink-0 text-right text-lg font-extrabold tabular-nums">{b.n}</span>{b.unit && <span className="-ml-1 shrink-0 text-xs text-white/60">{b.unit}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
            {slide.tracks && slide.tracks.length > 0 && (
              <ul className="flex flex-col gap-2" onPointerDown={stop} onPointerUp={stop}>
                {slide.tracks.map((t) => (
                  <li key={`${t.artist}|${t.title}`} className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-black/30 py-1.5 pr-2 pl-3">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}{t.artist ? <span className="text-white/55"> · {t.artist}</span> : null}</span>
                    <PlayButton track={t} size={30} />
                  </li>
                ))}
              </ul>
            )}
            {!slide.tracks && slide.lines && slide.lines.length > 0 && (
              <ul className="flex flex-wrap gap-2 text-sm font-medium text-white">
                {slide.lines.map((l) => (<Row key={l} color={color}>{l}</Row>))}
              </ul>
            )}
          </div>
        </div>

        {story.userId !== "__me__" && slide.itemId && (
          <Reply key={slide.itemId} itemId={slide.itemId} onFocusChange={(v) => { setPaused(v); setTyping(v); }} stop={stop} />
        )}
        <p className="relative px-4 pb-5 text-center text-[11px] text-white/40">Tap right or swipe left for next · tap left or swipe right for back · hold to pause</p>
      </div>
    </div>
  );
}

function Reply({ itemId, onFocusChange, stop }: { itemId: string; onFocusChange: (p: boolean) => void; stop: (e: React.PointerEvent) => void }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote((n) => (n === m ? null : n)), 3200); };
  return (
    <div className="relative flex flex-col gap-2 px-4 pb-2" onPointerDown={stop} onPointerUp={stop}>
      <div className="flex items-center justify-center gap-2">
        {QUICK.map((e) => (
          <button key={e} type="button" onClick={async () => { flash(`Sent ${e}`); const r = await toggleReaction(itemId, e, "set").catch(() => ({ ok: false, error: "No connection. Try again." })); if (!r.ok) flash(r.error ?? "Couldn't send that. Try again."); }} className="grid size-10 place-items-center rounded-full bg-white/10 text-xl transition-transform hover:scale-110 active:scale-95" aria-label={`React ${e}`}>{e}</button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (!text.trim() || sending) return;
          setSending(true);
          const r = await addComment(itemId, text).catch(() => ({ error: "No connection. Your reply is still here." }));
          setSending(false);
          if (r.error) flash(r.error); else { setText(""); flash("Reply sent"); }
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} onFocus={() => onFocusChange(true)} onBlur={() => onFocusChange(false)} maxLength={500} aria-label="Send a quick reply" placeholder="Send a quick reply…" className="min-w-0 flex-1 rounded-full border border-white/20 bg-black/30 px-4 py-2 text-base text-white placeholder:text-white/40 focus:border-white/50 focus:outline-none" />
        <button type="submit" disabled={!text.trim() || sending} className="rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">Send</button>
      </form>
      {note && <p role="status" className="text-center text-xs text-white/70">{note}</p>}
    </div>
  );
}

function Row({ color, children }: { color: string; children: ReactNode }) {
  return (
    <li className="flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-black/30 py-1.5 pr-3.5 pl-2.5">
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className="truncate">{children}</span>
    </li>
  );
}
