"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { card } from "@/components/ui";

const pad = (n: number) => String(n).padStart(2, "0");

/** Calm countdown to the 8 PM drop. When it reaches zero the page reloads its data, so the card appears on its own. */
export function TapcapCountdown({ unlockAt }: { unlockAt: number }) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  const left = now === null ? null : Math.max(0, unlockAt - now);
  useEffect(() => {
    if (left === 0) router.refresh();
  }, [left, router]);
  const s = left === null ? null : Math.floor(left / 1000);
  const clock = s === null ? "--:--:--" : `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return (
    <section className={`${card} rise mt-8 text-center`} aria-live="off">
      <div className="text-4xl" aria-hidden>🌙</div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Today&apos;s TapCap opens at 8 PM</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">Go live your day. Tap wraps it up for you this evening.</p>
      <div role="timer" aria-label={`Time until 8 PM: ${clock}`} className="mt-5 font-mono text-[min(2.25rem,11vw)] font-semibold tracking-tight tabular-nums">{clock}</div>
      <p className="mt-2 text-xs text-[var(--muted)]">in your time zone</p>
    </section>
  );
}
