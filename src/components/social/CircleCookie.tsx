"use client";

import { useEffect } from "react";

/** Remembers a circle invite through signup/login (set), or forgets it once it's been shown (clear). */
export function CircleCookie({ token, clear }: { token?: string; clear?: boolean }) {
  useEffect(() => {
    document.cookie = clear
      ? "tap_circle=; path=/; max-age=0; samesite=lax"
      : `tap_circle=${encodeURIComponent(token ?? "")}; path=/; max-age=${60 * 60 * 24 * 7}; samesite=lax`;
  }, [token, clear]);
  return null;
}
