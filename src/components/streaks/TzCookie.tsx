"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { saveTimeZone } from "@/lib/push/actions";

/** Remembers the browser's timezone so streak days roll over at the viewer's midnight. */
export function TzCookie() {
  const router = useRouter();
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!tz) return;
      if (!document.cookie.includes(`tap_tz=${encodeURIComponent(tz)}`)) {
        // First visit (or a new time zone): the page was just drawn in UTC, so draw it again with the right day boundaries.
        document.cookie = `tap_tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
        if (document.cookie.includes("tap_tz=")) router.refresh(); // skip if cookies are blocked, or this would repeat
      }
      // Also keep it on the account so the daily TapCap lands at the right local time.
      // Once per browser session (not once per browser): a second account on the same device must still get its zone saved.
      if (sessionStorage.getItem("tap_tz_saved") !== tz) {
        if (navigator.onLine) void saveTimeZone(tz).then(() => { try { sessionStorage.setItem("tap_tz_saved", tz); } catch {} }).catch(() => {});
      }
    } catch {}
  }, [router]);
  return null;
}
