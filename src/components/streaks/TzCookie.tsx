"use client";
import { useEffect } from "react";

/** Remembers the browser's timezone so streak days roll over at the viewer's midnight. */
export function TzCookie() {
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && !document.cookie.includes(`tap_tz=${encodeURIComponent(tz)}`)) {
        document.cookie = `tap_tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
      }
    } catch {}
  }, []);
  return null;
}
