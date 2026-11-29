"use client";

import { useEffect, useState } from "react";

const KEY = "tap_install_hint";

type Platform = "ios" | "android";

/** A gentle, one-time "Add to Home Screen" tip for phones, shown after the welcome tour. Dismiss and it never returns. */
export function InstallHint() {
  const [platform, setPlatform] = useState<Platform | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY)) return;
      if (!document.cookie.includes("tap_welcomed=1")) return;
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
      if (standalone) return;
      const ua = navigator.userAgent;
      const p: Platform | null = /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (p) setPlatform(p);
    } catch {}
  }, []);

  if (!platform) return null;
  const dismiss = () => { try { localStorage.setItem(KEY, "1"); } catch {} setPlatform(null); };

  return (
    <section aria-label="Add Tap to your home screen" className="mx-4 mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] md:hidden">
      <p className="text-sm font-semibold">Keep Tap on your home screen</p>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {platform === "ios"
          ? "Tap the Share button in Safari, then Add to Home Screen. It opens like an app, and it's how notifications work on iPhone."
          : "Open your browser menu (the three dots), then Install app or Add to Home screen. It opens like an app."}
      </p>
      <button type="button" onClick={dismiss} className="mt-3 inline-flex h-11 items-center rounded-full border border-[var(--border)] px-5 text-sm font-medium">
        Got it
      </button>
    </section>
  );
}
