import { keepVerified, unverifiedKeys } from "@/lib/feed/unverified";
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COMPARE_DAYS, COMPARE_KINDS, COMPARE_SELECT, COMPARE_SOURCES, type CompareRow } from "./compare";

/**
 * Recent comparable items for one person. Row-level security applies: for a friend this only
 * returns what they share with the viewer (verified, not paused, audience respected, no blocks).
 */
export async function loadCompareRows(supabase: SupabaseClient, userId: string): Promise<CompareRow[]> {
  const since = new Date(Date.now() - COMPARE_DAYS * 86_400_000).toISOString();
  const { data } = await supabase
    .from("items")
    .select(COMPARE_SELECT)
    .eq("user_id", userId)
    .in("source", [...COMPARE_SOURCES])
    .in("kind", [...COMPARE_KINDS])
    .gte("occurred_at", since)
    .order("occurred_at", { ascending: false })
    .limit(800)
    .returns<CompareRow[]>();
  return keepVerified(data ?? [], await unverifiedKeys(supabase, [userId]), userId);
}
