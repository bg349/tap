"use client";

import { useEffect, useState } from "react";
import type { FirstMonthData } from "@/lib/firstmonth/build";
import { drawFirstMonth, saveFirstMonth } from "@/lib/firstmonth/card";

export function FirstMonthView({ data }: { data: FirstMonthData }) {
  const [img, setImg] = useState<string | null>(null);
  const [state, setState] = useState<"busy" | "done" | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      try { await document.fonts?.ready; } catch {}
      if (!live) return;
      try { setImg(drawFirstMonth(data).toDataURL("image/png")); } catch { setImg(null); }
    })();
    return () => { live = false; };
  }, [data]);
  return (
    <>
      <div className="rise mt-8">
        <h1 className="text-3xl font-semibold tracking-tight">My first month</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Made on your device from what you share with friends. Hidden, paused and Only me apps are left out.</p>
      </div>
      <section className="rise mt-5 flex flex-col items-center gap-4">
        <div className="w-full max-w-[320px] overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface-2)] shadow-lg" style={{ aspectRatio: "9 / 16" }}>
          {img
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={img} alt={`${data.label.toLowerCase()}: ${data.line}`} className="h-full w-full object-cover" />
            : <div className="h-full w-full animate-pulse" />}
        </div>
        <button type="button" disabled={state === "busy" || !img} onClick={async () => {
          setState("busy");
          const r = await saveFirstMonth(data);
          if (r === "failed") { setState(null); return; }
          setState("done"); setTimeout(() => setState(null), 1800);
        }} className="h-11 w-full max-w-[320px] rounded-full bg-[var(--brand)] text-sm font-semibold text-[var(--brand-ink)] disabled:opacity-60">
          {state === "busy" ? "Making…" : state === "done" ? "Saved ✓" : "Save or share PNG"}
        </button>
      </section>
    </>
  );
}
