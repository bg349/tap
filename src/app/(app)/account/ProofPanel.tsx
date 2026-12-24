"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { button } from "@/components/ui";
import { CODE_SERVICES, type CodeSource, type LinkState } from "@/lib/verification/config";

const AUTO_EVERY_MS = 12_000;
const AUTO_MAX_RUNS = 25; // about five minutes of checking by itself, then it waits for the person

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/**
 * The "put this code in your profile" step. Everything a non-technical person has to do on a phone is one tap each:
 * one button copies the code and opens the right page, and Tap checks by itself whenever they come back or every few seconds.
 */
export function ProofPanel({
  source, code, expiresAt, claimed, tapLink, checkAction, checkState, checking,
}: {
  source: CodeSource;
  code: string;
  expiresAt: string | null;
  claimed: boolean;
  tapLink: (part: string, i: number) => ReactNode;
  checkAction: (form: FormData) => void;
  checkState: LinkState;
  checking: boolean;
}) {
  const svc = CODE_SERVICES[source];
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const quietRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const runs = useRef(0);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => { busy.current = checking; }, [checking]);

  const expiry = expiresAt ? Date.parse(expiresAt) : null;
  const left = expiry !== null && now !== null ? Math.max(0, Math.ceil((expiry - now) / 60000)) : null;
  const expired = expiry !== null && now !== null && expiry <= now;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    const first = setTimeout(() => setNow(Date.now()), 0);
    return () => { clearInterval(t); clearTimeout(first); };
  }, []);

  // When the code runs out, ask the page again: it then shows the one-tap "Get a new code".
  useEffect(() => { if (expired) router.refresh(); }, [expired, router]);

  // Tap checks by itself: when the person comes back to this tab or app, and every few seconds while it is open.
  useEffect(() => {
    const quiet = () => {
      if (document.visibilityState !== "visible" || busy.current || !formRef.current || !quietRef.current) return;
      if (runs.current >= AUTO_MAX_RUNS) { setGaveUp(true); return; }
      runs.current += 1;
      quietRef.current.value = "1";
      formRef.current.requestSubmit();
    };
    let soon: ReturnType<typeof setTimeout> | undefined;
    const onBack = () => { if (document.visibilityState === "visible") { runs.current = Math.min(runs.current, AUTO_MAX_RUNS - 5); setGaveUp(false); clearTimeout(soon); soon = setTimeout(quiet, 600); } };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    const t = setInterval(quiet, AUTO_EVERY_MS);
    return () => { document.removeEventListener("visibilitychange", onBack); window.removeEventListener("focus", onBack); clearInterval(t); clearTimeout(soon); };
  }, []);

  const copy = async () => { if (await copyText(code)) { setCopied(true); setTimeout(() => setCopied(false), 2500); } };
  const openName = source === "letterboxd" ? "Letterboxd" : svc.name;

  return (
    <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4" data-testid="proof-panel">
      <div className="text-sm font-medium">1. Copy your code</div>
      <div className="mt-2 flex items-center gap-2">
        <code className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-3 text-center font-mono text-lg tracking-wider whitespace-nowrap select-all">{code}</code>
        <button type="button" className="h-12 w-[5.5rem] shrink-0 rounded-xl border border-[var(--border)] text-sm font-medium" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
      </div>
      {left !== null && left <= 31 && !expired && <p className="mt-1.5 text-xs text-[var(--muted)]">Works for about {left} more minute{left === 1 ? "" : "s"}. If it runs out you can get another in one tap.</p>}

      <div className="mt-4 text-sm font-medium">2. Paste it into your {svc.name} {svc.field}</div>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-[var(--muted)]">
        {svc.steps.map((s) => (
          <li key={s}>{s.split("{TAP}").flatMap((part, i) => i === 0 ? [part] : [tapLink(part, i)])}</li>
        ))}
      </ol>
      {svc.app && <p className="mt-2 text-sm text-[var(--muted)]">{svc.app}</p>}
      <a
        href={svc.editUrl}
        target="_blank"
        rel="noreferrer"
        onClick={() => { void copy(); }}
        className={`${button} mt-3 inline-flex h-12 w-full items-center justify-center sm:w-auto`}
      >
        Copy code and open {openName}
      </a>

      <div className="mt-5 text-sm font-medium">3. Come back here</div>
      <form ref={formRef} action={checkAction} className="mt-2">
        <input type="hidden" name="source" value={source} />
        <input type="hidden" name="quiet" defaultValue="0" ref={quietRef} />
        <p role="status" className="flex items-center gap-2 text-sm text-[var(--muted)]">
          <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full bg-[var(--brand)] ${checking || gaveUp ? "" : "animate-pulse"}`} />
          {checking
            ? "Checking…"
            : gaveUp
            ? "Still waiting. Once you've saved it, press Check now."
            : checkState?.waiting
            ? "Not there yet. Tap keeps checking by itself, so just save it and come back."
            : "Waiting for your code. Tap checks by itself when you come back."}
        </p>
        <button type="submit" disabled={checking} onClick={() => { if (quietRef.current) quietRef.current.value = "0"; }} className="mt-3 h-11 rounded-xl border border-[var(--border)] px-4 text-sm font-medium disabled:opacity-60">
          Check now
        </button>
        {checkState?.error && <p role="alert" className="mt-3 text-sm text-[var(--loss)]">{checkState.error}</p>}
        {checkState?.notice && <p className="mt-3 text-sm text-[var(--win-text)]">{checkState.notice}</p>}
      </form>

      <p className="mt-4 text-xs text-[var(--muted)]">
        Wrong username?{" "}
        <button
          type="button"
          className="font-medium underline underline-offset-2"
          onClick={() => { const el = document.getElementById(`acct-${source}`); el?.scrollIntoView({ block: "center" }); el?.focus(); }}
        >
          Change it above
        </button>
        . {claimed
          ? "Your link keeps working while you do this. Once it says Verified you can remove the code from your profile."
          : "Once it says Verified you can remove the code from your profile. Until then, nothing from this account is shown to anyone."}
      </p>
    </div>
  );
}
