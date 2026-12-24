"use client";

import { signOut } from "@/app/auth/actions";
import { removePushSubscription } from "@/lib/push/actions";

/**
 * Signs out, first tidying this phone so the next person who uses it never sees traces of the last:
 * this device stops getting that person's notifications, the icon badge and the "seen stories" memory are cleared.
 */
export function SignOutForm() {
  const run = async () => {
    try {
      const reg = await navigator.serviceWorker?.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); } // must happen while still signed in
    } catch { /* no push on this device */ }
    try {
      localStorage.removeItem("tap_story_seen");
      localStorage.removeItem("tap_panel_pinned");
      sessionStorage.clear();
      await (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.();
      if ("caches" in window) await caches.delete("tap-badge");
    } catch { /* storage unavailable */ }
    await signOut();
  };
  return (
    <form action={run}>
      <button type="submit" className="hit text-sm text-[var(--muted)] underline-offset-4 hover:underline">
        Sign out
      </button>
    </form>
  );
}
