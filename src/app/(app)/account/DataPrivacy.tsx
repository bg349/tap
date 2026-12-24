"use client";

import { useActionState } from "react";
import { button, card, input } from "@/components/ui";
import { deleteAccount, type DeleteState } from "./data-actions";

export type PrivacyRow = { source: string; name: string; state: "friends" | "only-me" | "paused" };
const STATE_TEXT = { friends: "Friends can see it", "only-me": "Only you", paused: "Paused" } as const;

export function DataPrivacy({ rows = [], masterPaused = false }: { rows?: PrivacyRow[]; masterPaused?: boolean }) {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteAccount, undefined);
  return (
    <section className={`${card} mt-6`}>
      <h2 className="font-semibold">Your data and privacy</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">
        You decide what is shared, and with whom. Nothing is public, and you can change any of this at any time.
      </p>
      <ul className="mt-4 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)]">
        {rows.length === 0 ? (
          <li className="p-4 text-sm text-[var(--muted)]">No apps linked yet, so nothing is shared.</li>
        ) : rows.map((r) => {
          const st = masterPaused ? "paused" : r.state;
          return (
            <li key={r.source} className="flex items-center justify-between gap-3 p-4 text-sm">
              <span className="font-medium">{r.name}</span>
              <span className={st === "friends" ? "" : "text-[var(--muted)]"}>{STATE_TEXT[st]}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-[var(--muted)]">
        {masterPaused ? "All sharing is paused. " : ""}
        <a href="#pause" className="font-medium text-[var(--fg)] underline underline-offset-4">{masterPaused ? "Turn sharing back on" : "Pause all sharing"}</a>
        {" · "}
        <a href="/account/blocked" className="font-medium text-[var(--fg)] underline underline-offset-4">Blocked &amp; muted</a>
      </p>
      <a
        href="/api/export"
        download
        className="mt-5 inline-flex h-12 items-center justify-center rounded-xl border border-[var(--border)] px-5 font-medium"
      >
        Download my data
      </a>

      <details className="mt-6 border-t border-[var(--border)] pt-5">
        <summary className="hit cursor-pointer text-sm font-medium text-[var(--muted)]">Delete my account</summary>
        <form action={action} className="mt-4 space-y-3">
          <p className="text-sm text-[var(--muted)]">
            This removes your profile, linked accounts, feed activity, reactions and friendships. It can&apos;t be undone.
            Type <strong>DELETE</strong> to confirm.
          </p>
          <input name="confirm" autoComplete="off" className={input} placeholder="DELETE" aria-label="Type DELETE to confirm" />
          {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
          <button type="submit" disabled={pending} className={`${button} !bg-red-600 !text-white`}>
            {pending ? "Deleting…" : "Delete everything"}
          </button>
        </form>
      </details>
    </section>
  );
}
