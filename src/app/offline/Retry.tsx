"use client";

import { useEffect } from "react";

/** On the offline page: come back to Tap by itself once the signal returns, or on a tap. */
export function Retry() {
  useEffect(() => {
    const go = () => location.replace("/");
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, []);
  return (
    <button type="button" onClick={() => location.replace("/")} className="h-12 rounded-full bg-[var(--brand)] px-7 text-base font-semibold text-[var(--brand-ink)]">
      Try again
    </button>
  );
}
