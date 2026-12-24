"use client";

import { useState } from "react";

export type Note = { ok: boolean; text: string } | null;

/** One line under a privacy switch that says what just happened: saved, or not saved. Always in the page so screen readers announce it. */
export function SaveNote({ note, className = "" }: { note: Note; className?: string }) {
  return (
    <p role="status" aria-live="polite" className={`min-h-5 text-sm ${note && !note.ok ? "font-medium text-[var(--loss)]" : "text-[var(--muted)]"} ${className}`}>
      {note ? (note.ok ? "✓ " : "✕ ") + note.text : ""}
    </p>
  );
}

/** `run(saving, doneText)` calls the action, then shows what the database confirmed. Never says "saved" unless it was. */
export function useSaveNote() {
  const [note, setNote] = useState<Note>(null);
  async function run(action: () => Promise<{ ok: boolean }>, saved: string): Promise<boolean> {
    setNote(null);
    let ok = false;
    try { ok = (await action()).ok; } catch { ok = false; }
    setNote(ok ? { ok, text: saved } : { ok, text: "Didn't save, so nothing changed. Check your connection and try again." });
    return ok;
  }
  return { note, run };
}
