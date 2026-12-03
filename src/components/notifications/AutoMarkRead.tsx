"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect } from "react";
import { markSeen } from "@/lib/notifications/actions";
import { ping } from "./NotificationsLive";

/**
 * Opening the notifications screen marks everything as read and clears the nav badge.
 * Runs on every visit (not only when the server saw unread items, which can be stale),
 * writes straight from the browser so leaving quickly can't cancel it, and falls back
 * to the server action if that fails.
 */
export function AutoMarkRead() {
  useEffect(() => {
    let alive = true;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const run = async () => {
      let ok = false;
      if (url && key) {
        try {
          const supabase = createBrowserClient(url, key);
          const { error } = await supabase
            .from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
          ok = !error;
        } catch {}
      }
      if (!ok) { try { await markSeen(); } catch {} }
      if (alive) ping();
    };
    void run();
    // Catch anything that arrives while the screen stays open.
    const onVisible = () => document.visibilityState === "visible" && void run();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("tap:notification-arrived", run);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("tap:notification-arrived", run);
    };
  }, []);
  return null;
}
