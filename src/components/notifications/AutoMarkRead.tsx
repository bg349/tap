"use client";

import { useEffect } from "react";
import { markSeen } from "@/lib/notifications/actions";
import { ping } from "./NotificationsLive";

/** Opening the notifications screen marks everything as read and clears the nav badge. */
export function AutoMarkRead({ unread }: { unread: number }) {
  useEffect(() => {
    if (unread < 1) return;
    const t = setTimeout(() => { void markSeen().then(ping); }, 400);
    return () => clearTimeout(t);
  }, [unread]);
  return null;
}
