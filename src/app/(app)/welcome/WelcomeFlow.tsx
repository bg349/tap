"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { card } from "@/components/ui";

export type WelcomeStep = { id: string; title: string; blurb: string; body: ReactNode };

const DONE_COOKIE = "tap_welcomed";
const STEP_KEY = "tap_welcome_step";

function markDone() {
  try { document.cookie = `${DONE_COOKIE}=1; path=/; max-age=31536000; samesite=lax`; } catch {}
  try { sessionStorage.removeItem(STEP_KEY); } catch {}
}

/** Skippable welcome sequence. Every step can be skipped; "Skip all" or finishing sets a cookie so it is never offered again. */
export function WelcomeFlow({ steps, next = "/" }: { steps: WelcomeStep[]; next?: string }) {
  const router = useRouter();
  const [i, setI] = useState(0);

  // Resume where the person left off (e.g. after linking an app on another page).
  useEffect(() => {
    try {
      const n = Number(sessionStorage.getItem(STEP_KEY));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Number.isInteger(n) && n > 0 && n < steps.length) setI(n);
    } catch {}
  }, [steps.length]);
  useEffect(() => { try { sessionStorage.setItem(STEP_KEY, String(i)); } catch {} }, [i]);

  const finish = () => { markDone(); router.push(next); };
  const last = i === steps.length - 1;
  const s = steps[i];

  return (
    <div className="mt-8">
      <div className="flex items-center gap-3">
        <ol className="flex flex-1 gap-1.5" aria-label={`Step ${i + 1} of ${steps.length}`}>
          {steps.map((x, k) => (
            <li key={x.id} className={`h-1.5 flex-1 rounded-full transition-colors ${k <= i ? "bg-[var(--brand)]" : "bg-[var(--border)]"}`} />
          ))}
        </ol>
        <button type="button" onClick={finish} className="hit shrink-0 text-sm text-[var(--muted)] underline-offset-4 hover:underline">
          Skip all
        </button>
      </div>

      <p className="eyebrow mt-6">Step {i + 1} of {steps.length}</p>
      <h1 className="mt-1 text-4xl leading-[1.05] font-semibold tracking-tight">{s.title}</h1>
      <p className="mt-3 text-[var(--muted)]">{s.blurb}</p>

      <div className="mt-6" key={s.id}>{s.body}</div>

      <div className={`${card} mt-8 flex flex-wrap items-center gap-3 !p-3`}>
        {i > 0 ? (
          <button type="button" onClick={() => setI(i - 1)} className="h-11 rounded-full border border-[var(--border)] px-5 text-sm font-medium">
            Back
          </button>
        ) : (
          <Link href={next} onClick={markDone} className="hit px-3 text-sm text-[var(--muted)]">Not now</Link>
        )}
        <div className="flex-1" />
        {!last && (
          <button type="button" onClick={() => setI(i + 1)} className="h-11 px-3 text-sm text-[var(--muted)] hover:text-[var(--fg)]">
            Skip this step
          </button>
        )}
        <button
          type="button"
          onClick={last ? finish : () => setI(i + 1)}
          className="h-11 rounded-full bg-[var(--brand)] px-6 text-sm font-semibold text-[var(--brand-ink)]"
        >
          {last ? (next === "/" ? "Go to my feed" : "Continue") : "Next"}
        </button>
      </div>
    </div>
  );
}
