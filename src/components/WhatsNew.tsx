"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LATEST, OPEN_EVENT, RELEASES, VERSION_KEY } from "@/lib/changelog";
import { useDialogFocus } from "@/lib/useDialogFocus";

function readSeen(): string | null {
  try { return localStorage.getItem(VERSION_KEY); } catch { return null; }
}
function writeSeen(v: string) {
  try { localStorage.setItem(VERSION_KEY, v); } catch { /* private mode: just shows again next time */ }
}

/** "What's new" popup: shows once after each new release; also reopened from the footer version label. */
export function WhatsNew() {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  useDialogFocus(card, open, () => btn.current);

  useEffect(() => {
    const seen = readSeen();
    if (seen === LATEST.version) return;
    // A brand-new visitor has seen nothing before, so nothing is "new" to them: note the version and stay quiet.
    if (seen === null) { writeSeen(LATEST.version); return; }
    const t = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onOpen = () => { setAll(true); setOpen(true); };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  const close = useCallback(() => { writeSeen(LATEST.version); setOpen(false); setAll(false); }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;
  const list = all ? RELEASES : [LATEST];

  return (
    <div className="whatsnew-backdrop fixed inset-0 z-[100] flex items-end justify-center bg-black/45 p-4 backdrop-blur-sm sm:items-center" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="whatsnew-title"
        ref={card}
        onClick={(e) => e.stopPropagation()}
        className="whatsnew-card relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--fg)] shadow-[var(--shadow)]"
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 rounded-t-3xl bg-gradient-to-b from-[var(--brand)]/20 to-transparent" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand)] px-3 py-1 text-xs font-semibold text-[var(--brand-ink)]">
            ✨ What&apos;s new · v{LATEST.version}
          </span>
          <h2 id="whatsnew-title" className="mt-3 text-xl font-semibold tracking-tight">{LATEST.title}</h2>
          {list.map((r, i) => (
            <section key={r.version} className={i === 0 ? "mt-3" : "mt-6 border-t border-[var(--border)] pt-4"}>
              {all && (
                <h3 className="text-sm font-semibold">
                  v{r.version} <span className="font-normal text-[var(--muted)]">· {r.date}</span>
                </h3>
              )}
              <ul className="mt-2 space-y-2.5">
                {r.notes.map((n, j) => (
                  <li key={j} className="whatsnew-item flex gap-2.5 text-sm leading-snug" style={{ animationDelay: `${120 + j * 60}ms` }}>
                    <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--brand)]" />
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <button
            ref={btn}
            onClick={close}
            className="mt-6 w-full rounded-full bg-[var(--brand)] px-4 py-3 text-sm font-semibold text-[var(--brand-ink)] transition active:scale-[0.98] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

/** Small footer label: shows the version, opens the full release notes. */
export function VersionLabel() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      className="hit ml-auto underline-offset-4 hover:underline"
    >
      v{LATEST.version} · What&apos;s new
    </button>
  );
}
