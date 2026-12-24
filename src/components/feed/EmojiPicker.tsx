"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EMOJI_LIST, isSingleEmoji } from "@/lib/emoji";

// Dedupe (a few emoji were listed twice, which broke React keys).
const LIST = EMOJI_LIST.filter(([e], i, a) => a.findIndex(([x]) => x === e) === i);

const KEY = "tap_recent_emoji";
const QUICK = ["🔥", "👏", "😮", "😂"];

function loadRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]").slice(0, 8); } catch { return []; }
}

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  // The popup is portaled to <body> and fixed-positioned: feed cards use overflow-hidden,
  // which used to clip it, and it could run off the edge of small screens.
  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const b = btn.current?.getBoundingClientRect();
      if (!b) return;
      const w = Math.min(288, window.innerWidth - 16);
      const h = pop.current?.offsetHeight ?? 280;
      const left = Math.max(8, Math.min(b.left, window.innerWidth - w - 8));
      const above = b.top - h - 8;
      const top = above >= 8 ? above : Math.min(b.bottom + 8, Math.max(8, window.innerHeight - h - 8));
      setPos({ left, top });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, q]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  function pick(e: string) {
    try { localStorage.setItem(KEY, JSON.stringify([e, ...loadRecent().filter((x) => x !== e)].slice(0, 8))); } catch {}
    setOpen(false); setQ("");
    btn.current?.focus();
    onPick(e);
  }

  const term = q.trim().toLowerCase();
  const list = term ? LIST.filter(([e, k]) => k.includes(term) || e === term) : LIST;
  const typed = isSingleEmoji(q.trim()) ? q.trim() : null; // a pasted / keyboard-typed emoji

  return (
    <div ref={ref} className="relative">
      <button
        ref={btn}
        type="button"
        aria-label="Add reaction"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => { if (!open) { setRecent(loadRecent()); setPos(null); } setOpen((o) => !o); }}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] text-base text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)]"
      >
        +
      </button>
      {open && createPortal(
        <div
          ref={pop}
          role="dialog"
          aria-label="Pick an emoji"
          style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? "visible" : "hidden", width: "min(18rem, calc(100vw - 1rem))" }}
          className="fixed z-[100] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xl"
        >
          <input
            // Don't auto-open the phone keyboard: it covers the grid. Desktop still focuses.
            autoFocus={typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches}
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key !== "Enter" || e.nativeEvent.isComposing) return; e.preventDefault(); if (typed) pick(typed); else if (list[0]) pick(list[0][0]); }}
            aria-label="Search emoji, or paste any"
            placeholder="Search emoji, or paste any"
            maxLength={16}
            className="mb-2 h-10 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-base outline-none sm:text-sm"
          />
          {!term && (
            <div className="mb-1 flex flex-wrap gap-1 border-b border-[var(--border)] pb-1">
              {[...new Set([...QUICK, ...recent])].map((e) => (
                <button key={e} type="button" onClick={() => pick(e)} className="h-9 w-9 rounded-md text-xl hover:bg-[var(--surface-2)]">{e}</button>
              ))}
            </div>
          )}
          {typed && !list.some(([e]) => e === typed) && (
            <button type="button" onClick={() => pick(typed)} className="mb-1 flex h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-[var(--surface-2)]">
              <span className="text-2xl">{typed}</span> Use this emoji
            </button>
          )}
          <div className="grid max-h-48 grid-cols-7 gap-0.5 overflow-y-auto overscroll-contain" style={{ fontFamily: '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif' }}>
            {list.map(([e]) => (
              <button key={e} type="button" onClick={() => pick(e)} className="h-9 w-9 rounded-md text-xl hover:bg-[var(--surface-2)]">{e}</button>
            ))}
            {term && !list.length && !typed && <p className="col-span-7 p-2 text-sm text-[var(--muted)]">No match. Paste an emoji instead.</p>}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
