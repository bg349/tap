"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export interface Track {
  artist: string;
  title: string;
  art?: string | null;
  /** Where to open the full song if there is no preview. */
  link?: string | null;
}
type Status = "idle" | "loading" | "playing" | "paused" | "unavailable";
interface Ctx {
  track: Track | null;
  status: Status;
  play: (t: Track) => void;
  toggle: () => void;
  stop: () => void;
}

const PlayerCtx = createContext<Ctx | null>(null);
export const usePlayer = () => useContext(PlayerCtx);
export const sameTrack = (a: Track | null, b: Track) => !!a && a.title === b.title && a.artist === b.artist;

// 0.1s of silence. Played inside the tap so phones allow the real clip to start after the lookup.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

interface Resolved { url: string | null; art?: string | null; source?: string; link?: string | null }

/** One shared <audio> for the whole app, so a preview keeps playing as you move between pages. */
export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const cache = useRef(new Map<string, Resolved>());
  const token = useRef(0);
  const [track, setTrack] = useState<Track | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [source, setSource] = useState<string | null>(null);
  const [pos, setPos] = useState({ t: 0, d: 0 });

  const el = useCallback(() => {
    if (audio.current) return audio.current;
    const a = new Audio();
    a.preload = "none";
    a.addEventListener("playing", () => setStatus("playing"));
    a.addEventListener("pause", () => !a.ended && setStatus((s) => (s === "playing" ? "paused" : s)));
    a.addEventListener("ended", () => { setStatus("paused"); setPos((p) => ({ ...p, t: 0 })); a.currentTime = 0; });
    a.addEventListener("timeupdate", () => setPos({ t: a.currentTime, d: a.duration || 30 }));
    a.addEventListener("error", () => a.src && !a.src.startsWith("data:") && setStatus("unavailable"));
    audio.current = a;
    return a;
  }, []);

  const play = useCallback((t: Track) => {
    const a = el();
    if (sameTrack(track, t) && status !== "unavailable") {
      if (status === "playing") a.pause();
      else void a.play().catch(() => {});
      return;
    }
    const mine = ++token.current;
    setTrack(t);
    setStatus("loading");
    setSource(null);
    setPos({ t: 0, d: 30 });
    a.src = SILENCE;
    void a.play().catch(() => {});
    const key = `${t.artist}\u0000${t.title}`;
    const known = cache.current.get(key);
    const resolved = known
      ? Promise.resolve(known)
      : fetch(`/api/preview?artist=${encodeURIComponent(t.artist)}&title=${encodeURIComponent(t.title)}`)
          .then((r) => (r.ok ? (r.json() as Promise<Resolved>) : { url: null }))
          .catch(() => ({ url: null }) as Resolved);
    void resolved.then((r) => {
      if (mine !== token.current) return;
      cache.current.set(key, r);
      if (!r.url) { a.pause(); setStatus("unavailable"); return; }
      setSource(r.source ?? null);
      setTrack((cur) => (cur && sameTrack(cur, t) ? { ...cur, art: cur.art ?? r.art, link: cur.link ?? r.link } : cur));
      a.src = r.url;
      a.play().catch(() => setStatus("paused"));
    });
  }, [el, track, status]);

  const toggle = useCallback(() => {
    const a = audio.current;
    if (!a || !track) return;
    if (status === "playing") a.pause();
    else if (status === "paused") void a.play().catch(() => {});
  }, [track, status]);

  const stop = useCallback(() => {
    token.current++;
    const a = audio.current;
    if (a) { a.pause(); a.removeAttribute("src"); a.load(); }
    setTrack(null);
    setStatus("idle");
  }, []);

  const seek = (v: number) => { const a = audio.current; if (a) a.currentTime = v; };

  // Lock-screen / headset controls.
  useEffect(() => {
    if (!("mediaSession" in navigator) || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist, artwork: track.art ? [{ src: track.art, sizes: "300x300" }] : [] });
    navigator.mediaSession.setActionHandler("play", toggle);
    navigator.mediaSession.setActionHandler("pause", toggle);
  }, [track, toggle]);

  const value = useMemo(() => ({ track, status, play, toggle, stop }), [track, status, play, toggle, stop]);
  const open = track?.link || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${track?.artist ?? ""} ${track?.title ?? ""}`)}`;
  const openName = track?.link ? (source ?? "streaming") : "YouTube";

  return (
    <PlayerCtx.Provider value={value}>
      {children}
      {track && (
        <div role="region" aria-label="Music preview player" className="fixed inset-x-3 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-2 pr-3 shadow-[var(--shadow)] backdrop-blur-xl md:bottom-4 md:left-72 md:mx-0 md:ml-4 md:max-w-sm lg:right-20 lg:left-72">
          {track.art ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={track.art} alt="" width={44} height={44} className="size-11 shrink-0 rounded-lg object-cover" />
          ) : (
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-lg bg-[var(--surface-2)] text-lg">♪</span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{track.title}</div>
            {status === "unavailable" ? (
              <div className="truncate text-xs text-[var(--muted)]">No preview found · <a href={open} target="_blank" rel="noreferrer" className="underline underline-offset-2">Open in {openName}</a></div>
            ) : (
              <>
                <div className="truncate text-xs text-[var(--muted)]">{track.artist} · {status === "loading" ? "Loading…" : "30s preview"}{source ? ` · ${source}` : ""}</div>
                <input type="range" aria-label="Seek" min={0} max={pos.d || 30} step={0.1} value={pos.t} onChange={(e) => seek(Number(e.target.value))} className="mt-1 block h-1 w-full accent-[var(--brand)]" />
              </>
            )}
          </div>
          {status !== "unavailable" && (
            <>
              <button type="button" onClick={toggle} disabled={status === "loading"} aria-label={status === "playing" ? "Pause" : "Play"} className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--fg)] text-[var(--bg)] disabled:opacity-50">
                {status === "playing" ? "❚❚" : status === "loading" ? "…" : "▶"}
              </button>
              <a href={open} target="_blank" rel="noreferrer" title={`Open in ${openName}`} className="shrink-0 text-xs text-[var(--muted)] underline underline-offset-2">Open</a>
            </>
          )}
          <button type="button" onClick={stop} aria-label="Close player" className="shrink-0 px-1 text-[var(--muted)]">✕</button>
        </div>
      )}
    </PlayerCtx.Provider>
  );
}
