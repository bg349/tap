"use client";
import { useEffect } from "react";
import { saveTimeZone } from "@/lib/push/actions";

/** Remembers the browser's timezone so streak days roll over at the viewer's midnight. */
export function TzCookie() {
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && !document.cookie.includes(`tap_tz=${encodeURIComponent(tz)}`)) {
        document.cookie = `tap_tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
      }
      // Also keep it on the account so the daily Tapcap lands at the right local time.
      if (tz && localStorage.getItem("tap_tz_saved") !== tz) {
        void saveTimeZone(tz).then(() => { try { localStorage.setItem("tap_tz_saved", tz); } catch {} }).catch(() => {});
      }
    } catch {}
  }, []);
  return null;
}
