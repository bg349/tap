import "server-only";
import { LookupFailed } from "@/lib/feed/lookup";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadFriendships, type Person } from "./queries";

export interface FriendGroup {
  id: string;
  name: string;
  memberIds: string[];
}

/** All of my groups, newest first. Members are filtered to people who are still my friends. */
export async function loadGroups(supabase: SupabaseClient, me: string): Promise<FriendGroup[]> {
  const { data: groups } = await supabase
    .from("friend_groups")
    .select("id,name")
    .eq("owner_id", me)
    .order("created_at", { ascending: false });
  if (!groups?.length) return [];
  const { data: members } = await supabase
    .from("friend_group_members")
    .select("group_id,friend_id")
    .in("group_id", groups.map((g) => g.id));
  const byGroup = new Map<string, string[]>();
  for (const m of members ?? []) {
    const list = byGroup.get(m.group_id) ?? [];
    list.push(m.friend_id);
    byGroup.set(m.group_id, list);
  }
  return groups.map((g) => ({ id: g.id, name: g.name, memberIds: byGroup.get(g.id) ?? [] }));
}

/** One group with its current-friend members and all friends (for the editor). */
export async function loadGroup(supabase: SupabaseClient, me: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: g } = await supabase.from("friend_groups").select("id,name").eq("id", id).eq("owner_id", me).maybeSingle();
  if (!g) return null;
  const [{ data: rows }, { friends, failed }] = await Promise.all([
    supabase.from("friend_group_members").select("friend_id").eq("group_id", id),
    loadFriendships(supabase, me),
  ]);
  if (failed) throw new LookupFailed("your friends");
  const ids = new Set((rows ?? []).map((r) => r.friend_id as string));
  const all: Person[] = friends.map((f) => f.person);
  return { id: g.id as string, name: g.name as string, members: all.filter((p) => ids.has(p.id)), friends: all };
}
