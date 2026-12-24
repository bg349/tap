"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

const PULL = 70; // px of drag that triggers a refresh

/** The small things that make the home-screen version feel like an app: offline notice, keyboard handling, pull to refresh. */
export function AppFeel() {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [pull, setPull] = useState(0);
  const [busy, startRefresh] = useTransition();
  const pullRef = useRef(0);

  // Weak signal: say so instead of leaving a page that quietly isn't updating.
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    // The phone says "online" a moment before data really flows; refreshing too early makes Next fall back to a full page load,
    // which lands on the offline page. So check with a tiny request first.
    const back = () => {
      setOnline(true);
      fetch("/icons/icon-192.png", { method: "HEAD", cache: "no-store" }).then((r) => { if (r.ok) router.refresh(); }).catch(() => {});
    };
    sync();
    window.addEventListener("offline", sync);
    window.addEventListener("online", back);
    return () => { window.removeEventListener("offline", sync); window.removeEventListener("online", back); };
  }, [router]);

  // Keyboard: keep the field being typed in visible, and tuck the tab bar away while the keyboard is up.
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    const onResize = () => {
      if (!vv) return;
      if (vv.scale <= 1.05 && window.innerHeight - vv.height > 150) root.setAttribute("data-kb", "1"); else root.removeAttribute("data-kb");
    };
    const onFocus = (e: FocusEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || !/^(INPUT|TEXTAREA)$/.test(t.tagName)) return;
      setTimeout(() => { if (document.activeElement === t) t.scrollIntoView({ block: "center", behavior: "auto" }); }, 350);
    };
    vv?.addEventListener("resize", onResize);
    document.addEventListener("focusin", onFocus);
    return () => { vv?.removeEventListener("resize", onResize); document.removeEventListener("focusin", onFocus); root.removeAttribute("data-kb"); };
  }, []);

  // Pull to refresh: only in the installed app (Safari has its own), only from the very top, only a mostly vertical drag,
  // and never inside a story, dialog or anything that scrolls on its own.
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    let x0 = 0, y0 = 0, active = false, locked = false;
    const start = (e: TouchEvent) => {
      const t = e.target as HTMLElement;
      active = false; locked = false;
      if (e.touches.length !== 1 || (document.scrollingElement?.scrollTop ?? 1) > 0) return;
      if (document.body.style.overflow === "hidden" || document.documentElement.hasAttribute("data-kb")) return;
      if (t.closest('[role="dialog"], input, textarea, select, [data-no-ptr]')) return;
      for (let el: HTMLElement | null = t; el && el !== document.body; el = el.parentElement) {
        const o = getComputedStyle(el);
        if (/(auto|scroll)/.test(o.overflowY + o.overflowX) && (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)) return;
      }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; active = true;
    };
    const move = (e: TouchEvent) => {
      if (!active) return;
      const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
      if (!locked) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) { active = false; return; } if (dy > 12) locked = true; else return; }
      if (dy <= 0) { pullRef.current = 0; setPull(0); return; }
      pullRef.current = Math.min(dy * 0.5, 90); setPull(pullRef.current);
    };
    const end = () => {
      if (active && locked && pullRef.current * 2 >= PULL * 1.0 + 30) startRefresh(() => router.refresh());
      active = false; locked = false; pullRef.current = 0; setPull(0);
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);
    return () => { document.removeEventListener("touchstart", start); document.removeEventListener("touchmove", move); document.removeEventListener("touchend", end); document.removeEventListener("touchcancel", end); };
  }, [router]);

  return (
    <>
      {!online && (
        <div role="status" className="fixed inset-x-0 top-0 z-50 bg-[var(--surface)] px-4 pt-[env(safe-area-inset-top)] text-center text-sm text-[var(--muted)] shadow-[var(--shadow)]">
          <p className="py-2">You&apos;re offline. Tap will catch up when your signal is back.</p>
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+3.5rem)] z-40 flex justify-center" style={{ opacity: busy ? 1 : Math.min(pull / 45, 1), transform: `translateY(${busy ? 8 : pull * 0.4}px)` }}>
        {(busy || pull > 8) && <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs text-[var(--muted)] shadow-[var(--shadow)]">{busy ? "Refreshing…" : pull * 2 >= PULL + 30 ? "Release to refresh" : "Pull to refresh"}</span>}
      </div>
    </>
  );
}
