"use client";

import { useEffect, useState, useTransition } from "react";
import { endPrivateSession, startPrivateSession } from "@/lib/social/actions";
import { SaveNote, useSaveNote } from "./SaveNote";

const PRESETS: { label: string; minutes: number }[] = [
  { label: "30 min", minutes: 30 },
  { label: "1 hour", minutes: 60 },
  { label: "2 hours", minutes: 120 },
];

function untilTomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return Math.max(1, Math.round((d.getTime() - Date.now()) / 60000));
}

function fmt(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

/** Quick "private session" control: pick a duration, see a countdown, end early. Auto-resumes in the database. */
export function PrivateSessionControl({ endsAt, variant }: { endsAt: string | null; variant: "side" | "top" | "card" }) {
  const [open, setOpen] = useState(variant === "card");
  const [now, setNow] = useState<number | null>(null);
  const [custom, setCustom] = useState("45");
  const [pending, start] = useTransition();
  const { note, run } = useSaveNote();
  const end = endsAt ? new Date(endsAt).getTime() : null;

  useEffect(() => {
    queueMicrotask(() => setNow(Date.now()));
    if (!end) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [end]);

  const active = end !== null && now !== null && end > now;
  const begin = (m: number) => start(async () => { const ok = await run(() => startPrivateSession(m), "Private session started. Friends see nothing from you until it ends."); if (ok && variant !== "card") setOpen(false); });
  const stop = () => start(async () => { await run(() => endPrivateSession(), "Private session ended. What you did during it stays hidden."); });

  const options = (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" disabled={pending} onClick={() => begin(p.minutes)}
            className="hit rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium hover:border-[var(--brand)] disabled:opacity-60">
            {p.label}
          </button>
        ))}
        <button type="button" disabled={pending} onClick={() => begin(untilTomorrow())}
          className="hit rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium hover:border-[var(--brand)] disabled:opacity-60">
          Until tomorrow
        </button>
      </div>
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const m = Math.floor(Number(custom)); if (m >= 1 && m <= 10080) begin(m); }}>
        <input type="number" min={1} max={10080} value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Custom minutes"
          className="w-20 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-base" />
        <span className="text-sm text-[var(--muted)]">minutes</span>
        <button type="submit" disabled={pending} className="hit ml-auto rounded-full bg-[var(--brand)] px-4 py-1.5 text-sm font-semibold text-[var(--brand-ink)] disabled:opacity-60">Start</button>
      </form>
    </div>
  );

  const blurb = "Nothing you do shows to friends while it runs, and anything that happens during it stays hidden afterwards. It ends by itself.";

  if (variant === "card") {
    return (
      <section className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5">
        <div className="font-semibold">{active ? "Private session is on" : "Private session"}</div>
        <p className="mt-1 mb-4 text-sm text-[var(--muted)]">
          {active ? `Ends in ${fmt(end! - now!)}. ${blurb}` : blurb}
        </p>
        <SaveNote note={note} className="mb-3" />
        {active ? (
          <button type="button" disabled={pending} onClick={stop} className="rounded-full bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-[var(--brand-ink)] disabled:opacity-60">
            End private session
          </button>
        ) : options}
      </section>
    );
  }

  const trigger = (
    <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
      className={`hit flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${active ? "bg-[var(--brand)] text-[var(--brand-ink)]" : "border border-[var(--border)] text-[color-mix(in_srgb,var(--fg)_70%,var(--muted))] hover:text-[var(--fg)]"}`}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="4" y="11" width="16" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      {active ? `Private · ${fmt(end! - now!)}` : "Private session"}
    </button>
  );

  return (
    <div className={`relative ${variant === "top" ? "ml-auto mr-3" : "mx-3 mb-2"}`}>
      {trigger}
      {open && (
        <div className={`absolute z-30 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow)] ${variant === "top" ? "right-0 top-10" : "bottom-10 left-0"}`}>
          <div className="font-semibold">{active ? "Private session is on" : "Go private"}</div>
          <p className="mt-1 mb-3 text-xs text-[var(--muted)]">{blurb}</p>
          <SaveNote note={note} className="mb-2 !text-xs" />
          {active ? (
            <button type="button" disabled={pending} onClick={stop} className="rounded-full bg-[var(--brand)] px-4 py-1.5 text-sm font-semibold text-[var(--brand-ink)] disabled:opacity-60">
              End now
            </button>
          ) : options}
        </div>
      )}
    </div>
  );
}
