"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCountdown, unlockAt } from "@/lib/tapcap/schedule";
import { dayKey } from "@/lib/feed/streaks";

/** "TapCap drops daily at 8 PM" with a live countdown to the next 8 PM in the viewer's own time zone. */
export function TapcapDrop() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const calc = () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const now = Date.now();
      setLeft(unlockAt(dayKey(now, tz), tz) - now);
    };
    calc();
    const id = setInterval(calc, 30_000);
    return () => clearInterval(id);
  }, []);
  if (left === null) return null;
  if (left <= 0) {
    return (
      <p className="mt-1 text-xs text-[var(--muted)]">
        🎬 Today&apos;s TapCap is ready · <Link href="/tapcap" className="font-semibold underline-offset-4 hover:underline">See it</Link>
      </p>
    );
  }
  return (
    <p className="mt-1 text-xs text-[var(--muted)]">
      🎬 Today&apos;s TapCap opens at <span className="font-semibold text-[var(--fg,inherit)]">8 PM</span> · in {formatCountdown(left)}
    </p>
  );
}
