"use client";

import { useEffect, useState } from "react";
import { fmtDuration } from "@/lib/feed/duration";

/** A duration since `start` (ms) that keeps counting on its own, e.g. "23 min". */
export function LiveSince({ start }: { start: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const t0 = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, []);
  return <span suppressHydrationWarning>{now === null ? "a while" : fmtDuration(now - start)}</span>;
}
