import "server-only";
import { SHELVED_IN } from "@/lib/providers/shelved";
import { cookies } from "next/headers";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readAllPages } from "./pages";
import { keepVerified, unverifiedKeys } from "./unverified";
import { STREAK_WINDOW_DAYS, buildStreaks, isValidTz, type Streak, type StreakRow } from "./streaks";

export async function viewerTz(): Promise<string> {
  const v = (await cookies()).get("tap_tz")?.value;
  const tz = v ? decodeURIComponent(v) : "";
  return isValidTz(tz) ? tz : "UTC";
}

type Rows = Map<string, StreakRow[]>;
const requestScope = cache(() => new Map<string, Promise<Rows>>());

/**
 * Streaks for several people at once. RLS hides anything the viewer may not see (paused apps, audience limits).
 * The home page asks for overlapping sets (stories row and feed cards): within one request each person is read once.
 * The memo lives only as long as the request, so nothing is shared between people or kept after a pause or block.
 */
export async function loadStreaks(
  supabase: SupabaseClient,
  userIds: string[],
  tz: string,
): Promise<Map<string, { overall: Streak; apps: Streak[] }>> {
  const out = new Map<string, { overall: Streak; apps: Streak[] }>();
  if (!userIds.length) return out;
  const memo = requestScope();
  const missing = userIds.filter((id) => !memo.has(id));
  if (missing.length) {
    const batch = readRows(supabase, missing);
    for (const id of missing) memo.set(id, batch.then((m) => new Map([[id, m.get(id) ?? []]])));
  }
  const parts = await Promise.all(userIds.map((id) => memo.get(id)!));
  userIds.forEach((id, i) => out.set(id, buildStreaks(parts[i].get(id) ?? [], tz)));
  return out;
}

async function readRows(supabase: SupabaseClient, userIds: string[]): Promise<Rows> {
  const since = new Date(Date.now() - STREAK_WINDOW_DAYS * 86_400_000).toISOString();
  // The API returns at most ~1000 rows per request, so read in pages: one chatty listener must not push
  // other people's older days out of the window (that would cut their streaks short).
  const [data, unverified] = await Promise.all([
    readAllPages<{ user_id: string; source: string; occurred_at: string }>((from, to) =>
      supabase
        .from("items")
        .select("id,user_id,source,occurred_at").not("source", "in", SHELVED_IN)
        .in("user_id", userIds)
        .gte("occurred_at", since)
        .order("occurred_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    unverifiedKeys(supabase, userIds),
  ]);
  const by: Rows = new Map();
  for (const r of keepVerified(data, unverified)) {
    const list = by.get(r.user_id) ?? [];
    list.push({ source: r.source, occurred_at: r.occurred_at });
    by.set(r.user_id, list);
  }
  return by;
}
