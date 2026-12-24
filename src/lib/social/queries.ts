import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface Person {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
}

export type Relation =
  | { state: "self" }
  | { state: "none" }
  | { state: "friends"; friendshipId: string }
  | { state: "sent"; friendshipId: string }
  | { state: "received"; friendshipId: string };

interface FriendshipRow {
  id: string;
  requester: string;
  addressee: string;
  status: "pending" | "accepted";
  created_at: string;
}

const person = (p: { id: string; handle: string; display_name: string; avatar_url?: string | null }): Person => ({
  id: p.id,
  handle: p.handle,
  displayName: p.display_name,
  avatarUrl: p.avatar_url ?? null,
});

/** Everything the friends screen needs: friends, incoming and outgoing requests. */
export async function loadFriendships(supabase: SupabaseClient, me: string) {
  const { data, error } = await supabase
    .from("friendships")
    .select("id,requester,addressee,status,created_at")
    .order("created_at", { ascending: false })
    .returns<FriendshipRow[]>();
  // `failed` means "we could not find out", which is not the same as "no friends": callers must say so, not show a new-user screen.
  if (error) return { friends: [], incoming: [], outgoing: [], failed: true as const };
  const rows = data ?? [];
  const otherIds = [...new Set(rows.map((r) => (r.requester === me ? r.addressee : r.requester)))];
  const { data: profs, error: profsError } = otherIds.length
    ? await supabase.from("profiles").select("id,handle,display_name,avatar_url").in("id", otherIds)
    : { data: [], error: null };
  if (profsError) return { friends: [], incoming: [], outgoing: [], failed: true as const };
  const byId = new Map((profs ?? []).map((p) => [p.id as string, person(p)]));
  const entry = (r: FriendshipRow) => ({
    friendshipId: r.id,
    person: byId.get(r.requester === me ? r.addressee : r.requester)!,
  });
  const ok = (r: FriendshipRow) => byId.has(r.requester === me ? r.addressee : r.requester);
  return {
    friends: rows.filter((r) => r.status === "accepted" && ok(r)).map(entry),
    incoming: rows.filter((r) => r.status === "pending" && r.addressee === me && ok(r)).map(entry),
    outgoing: rows.filter((r) => r.status === "pending" && r.requester === me && ok(r)).map(entry),
    failed: false as const,
  };
}

export async function pendingRequestCount(supabase: SupabaseClient, me: string) {
  const { count } = await supabase
    .from("friendships")
    .select("id", { count: "exact", head: true })
    .eq("addressee", me)
    .eq("status", "pending");
  return count ?? 0;
}

export async function relationTo(supabase: SupabaseClient, me: string, other: string): Promise<Relation> {
  if (me === other) return { state: "self" };
  const { data } = await supabase
    .from("friendships")
    .select("id,requester,status")
    .or(`and(requester.eq.${me},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${me})`)
    .maybeSingle();
  if (!data) return { state: "none" };
  if (data.status === "accepted") return { state: "friends", friendshipId: data.id };
  return data.requester === me ? { state: "sent", friendshipId: data.id } : { state: "received", friendshipId: data.id };
}

/** Username/name search via a database function: skips blocks both ways and never exposes email. */
export async function searchPeople(supabase: SupabaseClient, _me: string, q: string): Promise<Person[]> {
  const term = q.trim().slice(0, 30);
  if (term.length < 2) return [];
  const { data, error } = await supabase.rpc("search_people", { p_q: term, max_rows: 20 });
  if (!error) return ((data ?? []) as { id: string; handle: string; display_name: string; avatar_url: string | null }[]).map(person);
  // Fallback until the block/mute SQL has been run.
  const safe = term.toLowerCase().replace(/[%_\\,()]/g, "");
  if (safe.length < 2) return [];
  const { data: rows } = await supabase
    .from("profiles").select("id,handle,display_name,avatar_url")
    .or(`handle.ilike.%${safe}%,display_name.ilike.%${safe}%`).neq("id", _me).limit(20);
  return (rows ?? []).map(person);
}

/** People I've blocked and muted, for the settings list. */
export async function loadBlockedMuted(supabase: SupabaseClient, me: string) {
  const [b, m] = await Promise.all([
    supabase.from("blocks").select("blocked").eq("blocker", me).order("created_at", { ascending: false }),
    supabase.from("mutes").select("muted").eq("muter", me).order("created_at", { ascending: false }),
  ]);
  const ids = [...new Set([...(b.data ?? []).map((r) => r.blocked as string), ...(m.data ?? []).map((r) => r.muted as string)])];
  const { data: profs } = ids.length
    ? await supabase.from("profiles").select("id,handle,display_name,avatar_url").in("id", ids)
    : { data: [] };
  const byId = new Map((profs ?? []).map((p) => [p.id as string, person(p)]));
  const pick = (rows: Record<string, unknown>[] | null, k: string) =>
    (rows ?? []).map((r) => byId.get(r[k] as string)).filter((p): p is Person => !!p);
  return { blocked: pick(b.data, "blocked"), muted: pick(m.data, "muted") };
}

export async function isMuted(supabase: SupabaseClient, me: string, other: string) {
  const { data } = await supabase.from("mutes").select("muted").eq("muter", me).eq("muted", other).maybeSingle();
  return !!data;
}
