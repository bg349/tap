"use client";

import type { ReactNode } from "react";
import { button, card } from "@/components/ui";
import type { LinkView } from "@/lib/verification/config";
import { AudienceToggle } from "./AudienceToggle";
import { PauseToggle } from "./PauseControls";
import { StatusBadge, Unlink } from "./VerifyCard";

const NOTES: Record<string, string> = {
  ok: "Spotify linked.",
  taken: "That Spotify account is already linked to another Tap account.",
  state: "That sign-in expired. Press the button and try again.",
  failed: "Couldn't reach Spotify or it didn't approve. Try again.",
};

/** Spotify links by approving Tap on Spotify's own page; Spotify confirming is the proof of ownership. */
export function SpotifyCard({ view, icon, result, masterPaused = false }: { view: LinkView; icon: ReactNode; result?: string; masterPaused?: boolean }) {
  const verified = view.status === "verified";
  return (
    <section className={`${card} h-full !p-5`}>
      <div className="flex items-center gap-3">
        {icon}
        <div className="min-w-0 truncate font-semibold">Spotify</div>
        <StatusBadge status={view.status} />
      </div>
      <p className="mt-3 text-sm text-[var(--muted)]">Shows what you&apos;re playing on Spotify right now, and what you played lately. Tap can only read your listening and never changes anything.</p>
      {verified ? (
        <p className="mt-4 text-sm">Linked to <span className="font-medium">{view.account}</span>. Ownership confirmed.</p>
      ) : (
        <a href="/api/spotify/start" className={`${button} mt-5 inline-flex`}>Connect Spotify</a>
      )}
      {result && NOTES[result] && <p className="mt-3 text-sm text-[var(--muted)]" role="status">{NOTES[result]}</p>}
      {verified && (
        <div className="mt-6 border-t border-[var(--border)] pt-5">
          <div className="text-sm font-medium">Who can see these taps?</div>
          <AudienceToggle source="spotify" current={view.audience} />
          <PauseToggle source="spotify" paused={view.paused} masterPaused={masterPaused} />
        </div>
      )}
      {view.account && <Unlink source="spotify" />}
    </section>
  );
}
