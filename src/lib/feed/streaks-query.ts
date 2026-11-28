import "server-only";
import { SHELVED_IN } from "@/lib/providers/shelved";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STREAK_WINDOW_DAYS, buildStreaks, isValidTz, type Streak, type StreakRow } from "./streaks";

export async function viewerTz(): Promise<string> {
  const v = (await cookies()).get("tap_tz")?.value;
  const tz = v ? decodeURIComponent(v) : "";
  return isValidTz(tz) ? tz : "UTC";
}

/** Streaks for several people at once. RLS hides anything the viewer may not see (paused apps, audience limits). */
export async function loadStreaks(
  supabase: SupabaseClient,
  userIds: string[],
  tz: string,
): Promise<Map<string, { overall: Streak; apps: Streak[] }>> {
  const out = new Map<string, { overall: Streak; apps: Streak[] }>();
  if (!userIds.length) return out;
  const since = new Date(Date.now() - STREAK_WINDOW_DAYS * 86_400_000).toISOString();
  const { data } = await supabase
    .from("items")
    .select("user_id,source,occurred_at").not("source", "in", SHELVED_IN)
    .in("user_id", userIds)
    .gte("occurred_at", since)
    .order("occurred_at", { ascending: false })
    .limit(6000);
  const by = new Map<string, StreakRow[]>();
  for (const r of data ?? []) {
    const list = by.get(r.user_id) ?? [];
    list.push({ source: r.source, occurred_at: r.occurred_at });
    by.set(r.user_id, list);
  }
  for (const id of userIds) out.set(id, buildStreaks(by.get(id) ?? [], tz));
  return out;
}
