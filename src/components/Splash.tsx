"use client";
import { useEffect } from "react";

/** Server-rendered overlay (in layout) + this tiny client piece that fades it out once the app is ready. */
export function SplashHide() {
  useEffect(() => {
    const el = document.getElementById("tap-splash");
    if (!el) return;
    const shown = performance.now();
    const wait = Math.max(0, 450 - shown); // brief minimum so the logo registers, no long delays
    const t = setTimeout(() => {
      el.classList.add("tap-splash-out");
      setTimeout(() => { el.style.display = "none"; }, 400);
    }, wait);
    return () => clearTimeout(t);
  }, []);
  return null;
}

export function SplashScreen() {
  return (
    <div id="tap-splash" aria-hidden="true">
      <svg viewBox="0 0 64 64" className="tap-splash-logo">
        <defs><linearGradient id="splg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffa03c" /><stop offset="0.6" stopColor="#ff5a36" /><stop offset="1" stopColor="#ff3d7f" /></linearGradient></defs>
        <rect width="64" height="64" rx="16" fill="url(#splg)" />
        <circle cx="32" cy="32" r="7" fill="#fff" />
        <circle className="tap-ring r1" cx="32" cy="32" r="15" fill="none" stroke="#fff" strokeWidth="4" />
        <circle className="tap-ring r2" cx="32" cy="32" r="23" fill="none" stroke="#fff" strokeWidth="3" />
      </svg>
      <span className="tap-splash-word">tap</span>
    </div>
  );
}
