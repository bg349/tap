"use client";

import { useEffect, useState, useTransition } from "react";
import { CAPTION_MAX } from "@/lib/social/caption-limits";
import { setCaption } from "@/lib/social/captions";
import { ReportButton } from "./ReportButton";

const PROMPTS = ["Say something about this…", "What's the story?", "Any thoughts?", "Caption this…", "How was it?", "Tell your friends why…"];

/** A caption under a card. Friends see the text (and can report it); the owner can add, edit or remove it inline. */
export function Caption({ itemId, authorId, caption, isMe, className = "" }: { itemId: string; authorId: string; caption?: string | null; isMe: boolean; className?: string }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(caption ?? "");
  const [saved, setSaved] = useState<string | null | undefined>(caption);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [promptIdx, setPromptIdx] = useState(0);

  // Rotate the placeholder while the editor is open and empty (starts on a random prompt).
  useEffect(() => {
    if (!editing || text) return;
    queueMicrotask(() => setPromptIdx((i) => (i === 0 ? Math.floor(Math.random() * PROMPTS.length) : i)));
    const t = setInterval(() => setPromptIdx((i) => (i + 1) % PROMPTS.length), 3500);
    return () => clearInterval(t);
  }, [editing, text]);

  function save(value: string) {
    setError(null);
    start(async () => {
      const res = await setCaption(itemId, value);
      if (res.error) return setError(res.error);
      setSaved(value.trim() || null);
      setEditing(false);
    });
  }

  if (editing) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); save(text); }} className={`rounded-2xl bg-[var(--surface-2)] p-3 ${className}`}>
        <input
          autoFocus
          value={text}
          maxLength={CAPTION_MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder={PROMPTS[promptIdx]}
          aria-label="Caption"
          className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--muted)]"
        />
        {error && <p role="alert" className="mt-2 text-xs text-[var(--brand-text)]">{error}</p>}
        <div className="mt-2 flex items-center gap-2 text-xs">
          <span className="tabular-nums text-[var(--muted)]">{[...text].length}/{CAPTION_MAX}</span>
          <span className="flex-1" />
          <button type="button" onClick={() => { setEditing(false); setText(saved ?? ""); setError(null); }} className="rounded-full px-2.5 py-1 text-[var(--muted)] hover:bg-[var(--surface)]">Cancel</button>
          {saved && <button type="button" disabled={pending} onClick={() => save("")} className="rounded-full px-2.5 py-1 text-[var(--muted)] hover:bg-[var(--surface)]">Remove</button>}
          <button type="submit" disabled={pending || !text.trim()} className="rounded-full bg-[var(--brand)] px-3 py-1 font-semibold text-[var(--brand-ink)] disabled:opacity-50">{pending ? "Saving…" : "Save"}</button>
        </div>
      </form>
    );
  }

  if (saved) {
    return (
      <p className={`flex items-start gap-2 text-sm leading-snug ${className}`}>
        <span className="min-w-0 flex-1 break-words">&ldquo;{saved}&rdquo;</span>
        {isMe ? (
          <button type="button" onClick={() => { setText(saved); setEditing(true); }} className="shrink-0 text-xs text-[var(--muted)] hover:text-[var(--fg)]">Edit</button>
        ) : (
          <span className="shrink-0 text-xs text-[var(--muted)]"><ReportButton userId={authorId} label="Report" /></span>
        )}
      </p>
    );
  }
  if (!isMe) return null;
  return (
    <button type="button" onClick={() => setEditing(true)} className={`text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)] ${className}`}>
      + Add caption
    </button>
  );
}
