"use client";

import { useOptimistic, useTransition } from "react";
import { setAllPaused, setSourcePaused } from "@/lib/social/actions";
import { SaveNote, useSaveNote } from "@/components/privacy/SaveNote";

function Switch({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-[var(--brand)]" : "bg-[var(--border)]"}`}
    >
      <span className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

/** Per-app: sharing on (default) / paused. */
export function PauseToggle({ source, paused, masterPaused }: { source: string; paused: boolean; masterPaused: boolean }) {
  const [, start] = useTransition();
  const [value, setValue] = useOptimistic(paused);
  const { note, run } = useSaveNote();
  const sharing = !value && !masterPaused;
  return (
    <div className="mt-5 flex items-center gap-4 border-t border-[var(--border)] pt-5">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Share taps from this app</div>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {masterPaused
            ? "Everything is paused with the master switch above."
            : sharing
              ? "On. New taps reach the friends you chose."
              : "Paused. Friends see nothing from this app, and Tap stops reading it. Your history is kept."}
        </p>
        <SaveNote note={note} className="mt-1" />
      </div>
      <Switch
        on={sharing}
        label="Share taps from this app"
        onToggle={() => start(async () => {
          const next = !value;
          setValue(next);
          await run(() => setSourcePaused(source, next), next ? "Saved. This app is paused: friends see nothing from it." : "Saved. Sharing from this app is back on.");
        })}
      />
    </div>
  );
}

/** Master pause for all apps. */
export function MasterPause({ paused }: { paused: boolean }) {
  const [, start] = useTransition();
  const [value, setValue] = useOptimistic(paused);
  const { note, run } = useSaveNote();
  return (
    <section className="mt-8 flex items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5">
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{value ? "Sharing is paused" : "Sharing is on"}</div>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {value
            ? "Friends see nothing from any app until you turn this back on. Your links and history are kept."
            : "Turn off to pause every app at once. Your links and history are kept."}
        </p>
        <SaveNote note={note} className="mt-1" />
      </div>
      <Switch
        on={!value}
        label="Share taps from all apps"
        onToggle={() => start(async () => {
          const next = !value;
          setValue(next);
          await run(() => setAllPaused(next), next ? "Saved. Everything is paused: friends see nothing from any app." : "Saved. Sharing is back on for the apps you share.");
        })}
      />
    </section>
  );
}
