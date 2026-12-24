"use client";

import { useState } from "react";
import { timeAgo } from "@/lib/feed/time";

const SEEN = "tap_invite_prompt_seen";
const seenBefore = () => {
  try { return typeof window !== "undefined" && window.localStorage.getItem(SEEN) === "1"; } catch { return false; }
};
const markSeen = () => { try { window.localStorage.setItem(SEEN, "1"); } catch { /* storage unavailable */ } };

/** Shown once, right after an app is linked: what friends will see, then one button to ask a friend in. */
export function FirstLinkPayoff({ appName, preview, inviteUrl }: { appName: string; preview: { id: string; title: string; detail: string | null; occurredAt: string }[]; inviteUrl: string | null }) {
  // Only ever rendered after a link action, never during the server render, so reading storage here is safe.
  const [showInvite, setShowInvite] = useState(() => Boolean(inviteUrl) && !seenBefore());
  const [copied, setCopied] = useState(false);
  const [now] = useState(() => Date.now());

  async function invite() {
    if (!inviteUrl) return;
    markSeen();
    const text = "Join me on Tap and see what I'm up to live.";
    if (navigator.share) {
      try { await navigator.share({ title: "Tap", text, url: inviteUrl }); setShowInvite(false); return; } catch { /* cancelled: copy instead */ }
    }
    try { await navigator.clipboard.writeText(inviteUrl); setCopied(true); } catch { /* clipboard unavailable */ }
  }

  return (
    <div role="status" className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
      <p className="text-sm font-semibold">{appName} is linked.</p>
      {preview.length > 0 ? (
        <>
          <p className="mt-1 text-sm text-[var(--muted)]">This is what your friends will see:</p>
          <ul className="mt-3 space-y-2">
            {preview.map((p) => (
              <li key={p.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm">
                <div className="font-medium [overflow-wrap:anywhere]">{p.title}</div>
                <div className="mt-0.5 text-xs text-[var(--muted)]">{p.detail ? `${p.detail} · ` : ""}{timeAgo(p.occurredAt, now)}</div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-1 text-sm text-[var(--muted)]">Nothing recent yet. Your next {appName} activity shows up here and in your friends&apos; feeds within a minute.</p>
      )}
      {showInvite && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-4">
          <p className="min-w-0 flex-1 text-sm">It&apos;s better with one friend watching.</p>
          <button type="button" onClick={invite} className="h-11 rounded-full bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-ink)]">
            {copied ? "Link copied" : "Invite a friend"}
          </button>
          <button type="button" onClick={() => { markSeen(); setShowInvite(false); }} className="hit text-sm text-[var(--muted)] underline underline-offset-4">Not now</button>
        </div>
      )}
    </div>
  );
}
