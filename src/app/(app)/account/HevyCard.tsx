"use client";

import { useActionState, type ReactNode } from "react";
import { button, card, input, label } from "@/components/ui";
import { linkHevy } from "@/lib/verification/actions";
import type { LinkView } from "@/lib/verification/config";
import { AudienceToggle } from "./AudienceToggle";
import { PauseToggle } from "./PauseControls";
import { Msg, StatusBadge, Unlink } from "./VerifyCard";

/** Hevy links with a private API key instead of a code on a public profile. */
export function HevyCard({ view, icon, masterPaused = false }: { view: LinkView; icon: ReactNode; masterPaused?: boolean }) {
  const [state, action, pending] = useActionState(linkHevy, undefined);
  const verified = view.status === "verified";
  return (
    <section className={`${card} h-full !p-5`}>
      <div className="flex items-center gap-3">
        {icon}
        <div className="min-w-0 truncate font-semibold">Hevy</div>
        <StatusBadge status={view.status} />
      </div>
      <p className="mt-3 text-sm text-[var(--muted)]">Shows your lifting workouts: what you trained, how long, and how much you moved. Needs Hevy Pro for the API key.</p>
      {verified ? (
        <p className="mt-4 text-sm">Linked to <span className="font-medium">{view.account}</span>. Ownership confirmed.</p>
      ) : (
        <form action={action} className="mt-5">
          <label htmlFor="hevy-key" className={label}>Your Hevy API key</label>
          <div className="mt-2 flex flex-col gap-2">
            <input id="hevy-key" name="key" type="password" autoComplete="off" spellCheck={false} placeholder="Paste your API key" className={`${input} flex-1`} />
            <button type="submit" disabled={pending} className={button}>{pending ? "Checking…" : "Link Hevy"}</button>
          </div>
          <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
            <li>On a computer, open <a href="https://hevy.com/settings?developer" target="_blank" rel="noreferrer" className="font-medium text-[var(--brand-text)] underline underline-offset-2">hevy.com/settings?developer</a> and sign in.</li>
            <li>Press Generate API key (this needs Hevy Pro) and copy it.</li>
            <li>Paste it above and press Link Hevy. Tap only reads your workouts and never changes them.</li>
          </ol>
          <Msg state={state} />
        </form>
      )}
      {verified && (
        <div className="mt-6 border-t border-[var(--border)] pt-5">
          <div className="text-sm font-medium">Who can see these taps?</div>
          <AudienceToggle source="hevy" current={view.audience} />
          <PauseToggle source="hevy" paused={view.paused} masterPaused={masterPaused} />
        </div>
      )}
      {view.account && <Unlink source="hevy" />}
    </section>
  );
}
