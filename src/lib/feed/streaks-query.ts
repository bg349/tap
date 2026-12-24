import "server-only";
import { SHELVED_IN } from "@/lib/providers/shelved";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllPages } from "./pages";
import { keepVerified, unverifiedKeys } from "./unverified";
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
  // The API returns at most ~1000 rows per request, so read in pages: one chatty listener must not push
  // other people's older days out of the window (that would cut their streaks short).
  const data = await readAllPages<{ user_id: string; source: string; occurred_at: string }>((from, to) =>
    supabase
      .from("items")
      .select("id,user_id,source,occurred_at").not("source", "in", SHELVED_IN)
      .in("user_id", userIds)
      .gte("occurred_at", since)
      .order("occurred_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  const by = new Map<string, StreakRow[]>();
  for (const r of keepVerified(data, await unverifiedKeys(supabase, userIds))) {
    const list = by.get(r.user_id) ?? [];
    list.push({ source: r.source, occurred_at: r.occurred_at });
    by.set(r.user_id, list);
  }
  for (const id of userIds) out.set(id, buildStreaks(by.get(id) ?? [], tz));
  return out;
}
