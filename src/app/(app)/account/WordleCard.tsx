"use client";

import { useActionState, useRef, useState, type ReactNode } from "react";
import { button, card, input } from "@/components/ui";
import { linkWordle, shareWordle } from "@/lib/wordle/actions";
import type { LinkView } from "@/lib/verification/config";
import { AudienceToggle } from "./AudienceToggle";
import { PauseToggle } from "./PauseControls";
import { Msg, StatusBadge, Unlink } from "./VerifyCard";

/** Wordle has no API, so the owner shares each result: copy it in Wordle, tap once here. */
export function WordleCard({ view, icon, masterPaused = false, flash }: { view: LinkView; icon: ReactNode; masterPaused?: boolean; flash?: { kind: string; m: string } }) {
  const [linkState, link, linking] = useActionState(async () => linkWordle(), undefined);
  const [state, share, sharing] = useActionState(shareWordle, undefined);
  const [clip, setClip] = useState<string | undefined>();
  const form = useRef<HTMLFormElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const verified = view.status === "verified";

  async function pasteNow() {
    try {
      const t = await navigator.clipboard.readText();
      if (area.current) area.current.value = t;
      form.current?.requestSubmit();
    } catch {
      setClip("Your browser blocked the paste button. Paste into the box below instead.");
      area.current?.focus();
    }
  }

  return (
    <section id="wordle" className={`${card} h-full !p-5`}>
      <div className="flex items-center gap-3">
        {icon}
        <div className="min-w-0 truncate font-semibold">Wordle</div>
        <StatusBadge status={view.status} />
      </div>
      <p className="mt-3 text-sm text-[var(--muted)]">Share your daily Wordle: friends see your guesses as a colour grid, plus your streak. Wordle has no live connection, so you share each result yourself.</p>
      {flash && <p role="status" className={`mt-3 text-sm ${flash.kind === "ok" ? "text-[var(--win-text)]" : "text-[var(--loss)]"}`}>{flash.m}</p>}
      {!verified ? (
        <form action={link} className="mt-5">
          <button type="submit" disabled={linking} className={`${button} w-full`}>{linking ? "Adding…" : "Add Wordle"}</button>
          <Msg state={linkState} />
        </form>
      ) : (
        <form ref={form} action={share} className="mt-5">
          <button type="button" onClick={pasteNow} disabled={sharing} className={`${button} w-full`}>{sharing ? "Sharing…" : "Paste my Wordle"}</button>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
            <li>Finish today&apos;s Wordle and press Share (it copies your result).</li>
            <li>Come back here and press Paste my Wordle. Allow pasting if your phone asks.</li>
          </ol>
          <details className="mt-3 text-sm text-[var(--muted)]">
            <summary className="cursor-pointer">Paste button not working?</summary>
            <textarea ref={area} name="text" rows={4} placeholder="Wordle 1,700 4/6" className={`${input} mt-2 w-full`} />
            <button type="submit" disabled={sharing} className={`${button} mt-2`}>Share</button>
          </details>
          {clip && <p className="mt-2 text-xs text-[var(--muted)]">{clip}</p>}
          <Msg state={state} />
          <p className="mt-3 text-xs text-[var(--muted)]">On Android, if you install Tap to your home screen, Tap also appears in Wordle&apos;s Share menu, so sharing is one step.</p>
        </form>
      )}
      {verified && (
        <div className="mt-6 border-t border-[var(--border)] pt-5">
          <div className="text-sm font-medium">Who can see these taps?</div>
          <AudienceToggle source="wordle" current={view.audience} />
          <PauseToggle source="wordle" paused={view.paused} masterPaused={masterPaused} />
        </div>
      )}
      {view.account && <Unlink source="wordle" />}
    </section>
  );
}
