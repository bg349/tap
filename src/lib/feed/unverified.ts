import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Links made by typing a username and not yet proven (see pending-sql/instant_link.sql) are shown in the feed with an
 * "Unverified" tag, but they never count toward streaks, leaderboards, recaps or TapCap. Before that SQL is installed
 * the function doesn't exist and this returns an empty set (nothing is excluded, because nothing is unproven).
 */
export async function unverifiedKeys(supabase: SupabaseClient, userIds: string[]): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const out = new Set<string>();
  // The database function reads at most 200 people per call.
  for (let i = 0; i < userIds.length; i += 200) {
    const { data } = await supabase.rpc("unverified_sources", { p_users: userIds.slice(i, i + 200) });
    for (const u of (data ?? []) as { user_id: string; source: string }[]) out.add(`${u.user_id}:${u.source}`);
  }
  return out;
}

/** Rows without the unverified apps. `ownerId` is used for rows that carry no user_id. */
export function keepVerified<T extends { source: string; user_id?: string }>(rows: T[], unverified: Set<string>, ownerId?: string): T[] {
  if (!unverified.size) return rows;
  return rows.filter((r) => !unverified.has(`${r.user_id ?? ownerId}:${r.source}`));
}
