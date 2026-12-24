"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { toggleReaction } from "@/lib/social/actions";
import { EmojiPicker } from "./EmojiPicker";

type Reaction = { emoji: string; count: number; mine: boolean };

export function ReactionBar({ itemId, reactions }: { itemId: string; reactions: Reaction[] }) {
  const [, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Tap now, show it at once; if the server says no, the count slides back and we say why.
  const react = (emoji: string) =>
    start(async () => {
      flip(emoji);
      let res: Awaited<ReturnType<typeof toggleReaction>>;
      try { res = await toggleReaction(itemId, emoji); } catch { res = { ok: false, error: "No connection. Your reaction wasn't saved." }; }
      if (timer.current) clearTimeout(timer.current);
      if (res.ok) { setNote(null); return; }
      setNote(res.error ?? "Couldn't save that reaction.");
      timer.current = setTimeout(() => setNote(null), 4000);
    });
  const [shown, flip] = useOptimistic(reactions, (cur, emoji: string) => {
    const hadMine = cur.find((r) => r.mine)?.emoji;
    if (!cur.some((r) => r.emoji === emoji)) {
      return [...cur.map((r) => (r.emoji === hadMine ? { ...r, mine: false, count: r.count - 1 } : r)), { emoji, count: 1, mine: true }];
    }
    return cur.map((r) => {
      if (r.emoji === emoji) return r.mine ? { ...r, mine: false, count: r.count - 1 } : { ...r, mine: true, count: r.count + 1 };
      if (r.emoji === hadMine) return { ...r, mine: false, count: r.count - 1 };
      return r;
    });
  });

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Reactions">
      {shown.map((r) => (
        <button
          key={r.emoji}
          type="button"
          aria-pressed={r.mine}
          onClick={() => react(r.emoji)}
          className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-[transform,background-color] active:scale-95 ${
            r.mine
              ? "border-[var(--brand)] bg-[color-mix(in_srgb,var(--brand)_12%,transparent)]"
              : "border-[var(--border)] hover:bg-[var(--surface-2)]"
          }`}
        >
          <span>{r.emoji}</span>
          {r.count > 0 && <span className="tabular-nums text-[var(--muted)]">{r.count}</span>}
        </button>
      ))}
      <EmojiPicker onPick={react} />
      {note && <p role="status" className="w-full text-xs text-[var(--brand-text)]">{note}</p>}
    </div>
  );
}
