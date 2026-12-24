"use client";

import { useActionState, useState, type ReactNode } from "react";
import { button, card, input, label } from "@/components/ui";
import { checkVerification, proveClaim, startVerification, unlinkAccount } from "@/lib/verification/actions";
import { CODE_SERVICES, type CodeSource, type LinkView } from "@/lib/verification/config";
import { AudienceToggle } from "./AudienceToggle";
import { PauseToggle } from "./PauseControls";
import { FirstLinkPayoff } from "./FirstLinkPayoff";

export function StatusBadge({ status }: { status: LinkView["status"] }) {
  const map = {
    verified: ["Verified", "text-[var(--win-text)]"],
    pending: ["Pending verification", "text-amber-500"],
    expired: ["Code expired", "text-[var(--loss)]"],
    unverified: ["Needs verification", "text-amber-500"],
    claimed: ["Unverified", "text-amber-500"],
    none: ["Not linked", "text-[var(--muted)]"],
  } as const;
  const [text, cls] = map[status];
  return (
    <span className={`ml-auto inline-flex shrink-0 items-center gap-1.5 text-xs font-medium sm:text-sm ${cls}`}>
      {status === "verified" && (
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      )}
      {text}
    </span>
  );
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 flex items-center gap-2">
      <code className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-center font-mono text-lg tracking-widest select-all">{code}</code>
      <button
        type="button"
        className="h-12 rounded-xl border border-[var(--border)] px-4 text-sm font-medium"
        onClick={async () => {
          try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function Msg({ state }: { state: { error?: string; notice?: string } | undefined }) {
  return (
    <>
      {state?.error && <p role="alert" className="mt-3 text-sm text-[var(--loss)]">{state.error}</p>}
      {state?.notice && <p className="mt-3 text-sm text-[var(--win-text)]">{state.notice}</p>}
    </>
  );
}

export function Unlink({ source }: { source: string }) {
  const [state, action, pending] = useActionState(unlinkAccount, undefined);
  return (
    <form
      action={action}
      className="mt-4"
      onSubmit={(e) => {
        if (!window.confirm("Disconnect this account? Its taps will be removed from Tap. You can link it again any time.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="source" value={source} />
      <button type="submit" disabled={pending} className="hit text-sm text-[var(--loss)] underline underline-offset-4 disabled:opacity-50">
        {pending ? "Disconnecting…" : "Disconnect account"}
      </button>
      <Msg state={state} />
    </form>
  );
}

/** One card per service. Walks through: Not linked → Pending verification → Verified / Failed. */
export function VerifyCard({ source, view, icon, blurb, masterPaused = false, signIn, tap, instant = false }: { instant?: boolean; tap?: string | null; signIn?: { href: string; result?: string }; source: CodeSource; view: LinkView; icon: ReactNode; blurb?: string; masterPaused?: boolean }) {
  const svc = CODE_SERVICES[source];
  const [startState, startAction, starting] = useActionState(startVerification, undefined);
  const [checkState, checkAction, checking] = useActionState(checkVerification, undefined);
  const [proveState, proveAction, proving] = useActionState(proveClaim, undefined);
  const pending = view.status === "pending";
  const claimed = view.status === "claimed";
  const verified = view.status === "verified" || claimed;
  const justLinked = startState?.linked ? startState : checkState?.linked ? checkState : null;

  // The code steps, shared by a new link waiting for its code and by a working link that is being upgraded to Verified.
  const proofPanel = view.code && source !== "xbox" ? (
    <details open className="contents">
      <summary className="hidden">Steps</summary>
      <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
        <div className="text-sm font-medium">Prove it&apos;s you: put this code in your {svc.name} {svc.field}</div>
        <CopyCode code={view.code} />
        <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
          {svc.steps.map((s) => (
            <li key={s}>
              {s.split("{TAP}").flatMap((part, i) => i === 0 ? [part] : [
                tap ? (
                  <a key={i} href={`https://www.xbox.com/en-US/play/user/${encodeURIComponent(tap)}`} target="_blank" rel="noreferrer" className="font-medium text-[var(--brand-text)] underline underline-offset-2">{tap}</a>
                ) : "Tap's Xbox account",
                part,
              ])}
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a href={svc.editUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center rounded-xl border border-[var(--border)] px-4 text-sm font-medium">
            {source === "letterboxd" ? "Open Letterboxd" : `Open ${svc.name} settings`}
          </a>
          <form action={checkAction}>
            <input type="hidden" name="source" value={source} />
            <button type="submit" disabled={checking} className={`${button} h-11`}>{checking ? "Checking…" : "Check now"}</button>
          </form>
        </div>
        <p className="mt-3 text-xs text-[var(--muted)]">
          {claimed
            ? "The code works once and expires in 30 minutes. Your link keeps working while you do this, and you can remove the code afterwards."
            : "The code works once and expires in 30 minutes. You can remove it from your profile after it says Verified. Until verified, nothing from this account is shown to anyone."}
        </p>
        <Msg state={checkState} />
      </div>
    </details>
  ) : null;

  return (
    <section className={`${card} h-full !p-5`}>
      <div className="flex items-center gap-3">
        {icon}
        <div className="min-w-0 truncate font-semibold">{svc.name}</div>
        <StatusBadge status={view.status} />
      </div>
      {blurb && <p className="mt-3 text-sm text-[var(--muted)]">{blurb}</p>}

      {verified ? (
        <>
          <p className="mt-4 text-sm">
            Linked to <span className="font-medium">{view.account}</span>. {claimed ? "Friends see it marked Unverified until you prove it's yours." : "Ownership confirmed."}
          </p>
          {claimed && !view.code && (
            <form action={proveAction} className="mt-3">
              <input type="hidden" name="source" value={source} />
              <button type="submit" disabled={proving} className="h-11 rounded-full border border-[var(--border)] px-5 text-sm font-medium">
                {proving ? "Working…" : "Verify it's you"}
              </button>
              <p className="mt-2 text-xs text-[var(--muted)]">Earns the Verified mark, keeps anyone else from taking this account name on Tap, and lets it count toward your streaks, leaderboards and TapCap.</p>
              <Msg state={proveState} />
            </form>
          )}
          {claimed && proofPanel}
          {justLinked && <FirstLinkPayoff key={justLinked.notice} appName={svc.name} preview={justLinked.preview ?? []} inviteUrl={justLinked.inviteUrl ?? null} />}
          {view.failing && !view.paused && !masterPaused && (
            <div role="status" className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm">
              <p className="font-medium">{svc.name} isn&apos;t updating right now</p>
              <p className="mt-1 text-[var(--muted)]">
                The service may be having a moment, your profile may be private, or your username may have changed. Tap keeps trying on its own. If you changed your username, unlink this app below and link it again with the new name.
              </p>
              <form action={startAction} className="mt-3">
                <input type="hidden" name="source" value={source} />
                <input type="hidden" name="account" value={view.account ?? ""} />
                <input type="hidden" name="retry" value="1" />
                <button type="submit" disabled={starting} className="h-11 rounded-full border border-[var(--border)] px-5 text-sm font-medium">
                  {starting ? "Working…" : "Try again now"}
                </button>
                <Msg state={startState} />
              </form>
            </div>
          )}
        </>
      ) : (
        signIn ? (
          <div className="mt-5">
            <p className="text-sm text-[var(--muted)]">Press the button, sign in on Microsoft&apos;s own page, and approve. Tap only learns your gamertag and never sees your password.</p>
            <a href={signIn.href} className={`${button} mt-4 inline-flex items-center`}>{view.account ? "Verify with Microsoft" : "Sign in with Microsoft"}</a>
            {signIn.result === "ok" && <p className="mt-3 text-sm text-[var(--win-text)]">Xbox verified.</p>}
            {signIn.result && signIn.result !== "ok" && (
              <p role="alert" className="mt-3 text-sm text-[var(--loss)]">
                {signIn.result === "taken" ? "Another Tap account has already verified that gamertag." : signIn.result === "state" ? "That sign-in expired. Please try again." : "Microsoft couldn't confirm the sign-in. Please try again."}
              </p>
            )}
          </div>
        ) : (
        <>
          <form action={startAction} className="mt-5">
            <input type="hidden" name="source" value={source} />
            <label htmlFor={`acct-${source}`} className={label}>{svc.accountLabel}</label>
            <div className="mt-2 flex flex-col gap-2">
              <input
                id={`acct-${source}`}
                name="account"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={svc.placeholder}
                defaultValue={startState?.values?.account ?? view.account ?? ""}
                className={input}
              />
              <button type="submit" disabled={starting} className={button}>
                {starting ? "Working…" : source === "xbox" ? "Link gamertag" : instant ? "Link account" : pending || view.status === "expired" || view.status === "unverified" ? "Get a new code" : "Get a code"}
              </button>
            </div>
            {instant && <p className="mt-2 text-xs text-[var(--muted)]">Links in seconds. Friends see it marked Unverified until you prove it&apos;s yours.</p>}
            <Msg state={startState} />
          </form>

          {pending && proofPanel}
          {view.status === "expired" && (
            <p role="alert" className="mt-3 text-sm text-[var(--loss)]">That code expired. Press “Get a new code” to try again.</p>
          )}
        </>
        )
      )}

      {verified && (
        <div className="mt-6 border-t border-[var(--border)] pt-5">
          <div className="text-sm font-medium">Who can see these taps?</div>
          <AudienceToggle source={source} current={view.audience} />
          <PauseToggle source={source} paused={view.paused} masterPaused={masterPaused} />
        </div>
      )}
      {view.account && <Unlink source={source} />}
    </section>
  );
}
