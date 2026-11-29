"use client";
import { useEffect, useState } from "react";

/** "TapCap drops daily at 8 PM" with a live countdown to the next 8 PM in the viewer's own time zone. */
export function TapcapDrop() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const calc = () => {
      const now = new Date();
      const t = new Date(now);
      t.setHours(20, 0, 0, 0);
      if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1);
      setLeft(t.getTime() - now.getTime());
    };
    calc();
    const id = setInterval(calc, 30_000);
    return () => clearInterval(id);
  }, []);
  if (left === null) return null;
  const m = Math.ceil(left / 60_000);
  const eta = m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  return (
    <p className="mt-1 text-xs text-[var(--muted)]">
      🎬 TapCap drops daily at <span className="font-semibold text-[var(--fg,inherit)]">8 PM</span> · next in {eta}
    </p>
  );
}
