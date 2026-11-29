"use client";

import { useEffect, useState } from "react";

const KEY = "tap_calm";

function read(): boolean {
  try { return document.cookie.split("; ").includes(`${KEY}=1`); } catch { return false; }
}
function write(on: boolean) {
  try {
    document.cookie = `${KEY}=${on ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
    if (on) document.documentElement.setAttribute("data-calm", "");
    else document.documentElement.removeAttribute("data-calm");
  } catch {}
}

/** Applies the device's Calm mode (hides streak flames, streak slides and the leaderboard) on every page. */
export function CalmApply() {
  useEffect(() => { if (read()) document.documentElement.setAttribute("data-calm", ""); }, []);
  return null;
}

/** Account switch: Calm mode. Streaks and rankings disappear from this device; nothing changes for anyone else. */
export function CalmToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(read()); }, []);
  return (
    <section className="mt-4 flex items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5">
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Calm mode</div>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Hides streak flames, streak slides and the leaderboard on this device, so nothing nudges you to keep score. Friends are never told, and sharing stays your choice.
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Calm mode"
        onClick={() => { const v = !on; setOn(v); write(v); }}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-[var(--brand)]" : "bg-[var(--border)]"}`}
      >
        <span className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
      </button>
    </section>
  );
}
