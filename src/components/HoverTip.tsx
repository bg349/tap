"use client";
import { useEffect, useRef } from "react";

/** Instant dark tooltip for any element carrying `data-tip` (mouse hover only; no layout impact). */
export function HoverTip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cur: Element | null = null;
    const hide = () => { cur = null; el.style.opacity = "0"; };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const t = (e.target as Element | null)?.closest?.("[data-tip]") ?? null;
      if (!t) return hide();
      if (t === cur) return;
      cur = t;
      el.textContent = t.getAttribute("data-tip");
      const r = t.getBoundingClientRect();
      const w = el.offsetWidth;
      const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
      const above = r.top > 44;
      el.style.left = `${left}px`;
      el.style.top = `${above ? r.top - el.offsetHeight - 6 : r.bottom + 6}px`;
      el.style.opacity = "1";
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("pointerdown", hide);
    return () => { document.removeEventListener("pointerover", over); document.removeEventListener("scroll", hide, true); document.removeEventListener("pointerdown", hide); };
  }, []);
  return (
    <div ref={ref} role="tooltip" aria-hidden style={{ position: "fixed", opacity: 0, left: 0, top: 0 }} className="pointer-events-none z-[100] max-w-[min(18rem,calc(100vw-1rem))] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium leading-snug text-[var(--fg)] shadow-xl" />
  );
}
