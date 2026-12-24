"use client";

import { useEffect } from "react";

/** Shown once after an account is deleted: confirms it, and clears what this device still remembers about that person. */
export function DeletedNotice() {
  useEffect(() => {
    (async () => {
      try {
        const reg = await navigator.serviceWorker?.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        await sub?.unsubscribe(); // the server already dropped it; this stops the browser holding the address too
      } catch { /* no push on this device */ }
      try {
        localStorage.clear();
        sessionStorage.clear();
        await (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.();
        if ("caches" in window) await caches.delete("tap-badge");
      } catch { /* storage unavailable */ }
    })();
  }, []);
  return (
    <p role="status" className="mx-auto mt-4 max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-center text-sm">
      Your account is deleted: your profile, linked apps, activity, photo, reactions, comments and friendships are gone, and this device has forgotten you.
    </p>
  );
}
