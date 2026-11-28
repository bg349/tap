"use client";

import { useEffect, useRef, useState } from "react";
import { EMOJI_LIST } from "@/lib/emoji";

const KEY = "tap_recent_emoji";
const QUICK = ["🔥", "👏", "😮", "😂"];

function loadRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]").slice(0, 8); } catch { return []; }
}

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  function pick(e: string) {
    try { localStorage.setItem(KEY, JSON.stringify([e, ...loadRecent().filter((x) => x !== e)].slice(0, 8))); } catch {}
    setOpen(false); setQ("");
    onPick(e);
  }

  const term = q.trim().toLowerCase();
  const list = term ? EMOJI_LIST.filter(([e, k]) => k.includes(term) || e === term) : EMOJI_LIST;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Add reaction"
        aria-expanded={open}
        onClick={() => { if (!open) setRecent(loadRecent()); setOpen((o) => !o); }}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] text-base text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)]"
      >
        +
      </button>
      {open && (
        <div className="absolute bottom-11 left-0 z-30 w-72 max-w-[80vw] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xl">
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && list[0]) pick(list[0][0]); }}
            placeholder="Search emoji, or paste any"
            maxLength={16}
            className="mb-2 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm outline-none"
          />
          {!term && (
            <div className="mb-1 flex flex-wrap gap-1 border-b border-[var(--border)] pb-1">
              {[...new Set([...QUICK, ...recent])].map((e) => (
                <button key={e} type="button" onClick={() => pick(e)} className="h-8 w-8 rounded-md text-lg hover:bg-[var(--surface-2)]">{e}</button>
              ))}
            </div>
          )}
          <div className="grid max-h-48 grid-cols-8 gap-0.5 overflow-y-auto">
            {list.map(([e]) => (
              <button key={e} type="button" onClick={() => pick(e)} className="h-8 w-8 rounded-md text-lg hover:bg-[var(--surface-2)]">{e}</button>
            ))}
            {term && !list.length && <p className="col-span-8 p-2 text-sm text-[var(--muted)]">No match. Paste an emoji instead.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
