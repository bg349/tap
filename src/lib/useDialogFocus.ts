"use client";
import { useEffect, type RefObject } from "react";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Keyboard behaviour every popup needs: focus moves into it when it opens, Tab and Shift+Tab stay inside
 * until it closes, and focus goes back to whatever opened it. `ref` is the dialog's own element;
 * `initial` can pick which control gets focus first (default: the first one, or the dialog itself).
 */
export function useDialogFocus(ref: RefObject<HTMLElement | null>, active = true, initial?: () => HTMLElement | null | undefined) {
  useEffect(() => {
    const box = ref.current;
    if (!active || !box) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const items = () => [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.offsetParent !== null || e === document.activeElement);
    if (!box.hasAttribute("tabindex")) box.tabIndex = -1;
    const first = initial?.() ?? items()[0] ?? box;
    first.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const list = items();
      if (!list.length) { e.preventDefault(); box.focus(); return; }
      const a = document.activeElement;
      if (!box.contains(a)) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus(); return; }
      if (e.shiftKey && (a === list[0] || a === box)) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && a === list[list.length - 1]) { e.preventDefault(); list[0].focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ref]);
}
