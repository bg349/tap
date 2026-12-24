"use client";

import { useEffect, useState } from "react";

type Mode = "system" | "light" | "dark";
const KEY = "tap_theme";
const COLORS = { light: "#f7f2f6", dark: "#110a1b" };

function apply(mode: Mode) {
  const root = document.documentElement;
  if (mode === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", mode);
  // Keep the browser bar colour in step with a manual choice.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m, i) => {
    const el = m as HTMLMetaElement;
    if (mode === "system") el.content = i === 0 ? COLORS.light : COLORS.dark;
    else el.content = COLORS[mode];
  });
}

/** Account setting: follow the device's light/dark setting, or force one. Stored on this device only. */
export function ThemeToggle() {
  const [mode, setMode] = useState<Mode>("system");
  useEffect(() => {
    try {
      const v = localStorage.getItem(KEY);
      if (v === "light" || v === "dark") queueMicrotask(() => setMode(v));
    } catch {}
  }, []);
  const choose = (m: Mode) => {
    setMode(m);
    try { if (m === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, m); } catch {}
    apply(m);
  };
  const opts: { id: Mode; label: string }[] = [
    { id: "system", label: "Auto" },
    { id: "light", label: "Light" },
    { id: "dark", label: "Dark" },
  ];
  return (
    <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5">
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold">Appearance</h3>
        <p className="mt-1 text-sm text-[var(--muted)]">Auto follows your device&apos;s light or dark setting. Only changes this device.</p>
      </div>
      <div role="radiogroup" aria-label="Appearance" className="flex max-w-full flex-wrap items-center gap-1 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-0.5 text-sm font-medium">
        {opts.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={mode === o.id}
            onClick={() => choose(o.id)}
            className={`hit rounded-full px-3.5 py-1.5 transition-colors ${mode === o.id ? "bg-[var(--fg)] text-[var(--bg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </section>
  );
}
