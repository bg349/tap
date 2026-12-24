import "server-only";
import { SHELVED_IN } from "@/lib/providers/shelved";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FeedItem } from "@/lib/providers/types";
import { dedupeMusic } from "./group";
import { loadStreaks, viewerTz } from "./streaks-query";

export const REACTION_EMOJI = ["🔥", "👏", "😮", "😂"] as const;

export interface FeedPost extends FeedItem {
  author: { id: string; handle: string; displayName: string; avatarUrl: string | null; streak: number };
  reactions: { emoji: string; count: number; mine: boolean }[];
  commentCount: number;
  /** Newest comment, shown as a one-line teaser under the card so a thread is visible without opening it. */
  latestComment?: { name: string; body: string } | null;
  /** The author linked this app by typing the username and hasn't proven it yet (shown as a small "Unverified" tag). */
  unverified?: boolean;
}

interface Row {
  id: string;
  user_id: string;
  source: string;
  kind: string;
  title: string;
  detail: string | null;
  payload: Record<string, unknown>;
  occurred_at: string;
  profiles: { handle: string; display_name: string; avatar_url: string | null } | null;
}

/** Newest-first items the viewer is allowed to see (RLS decides), optionally for one person. */
export async function loadPosts(
  supabase: SupabaseClient,
  viewerId: string,
  opts: { userId?: string; userIds?: string[]; itemId?: string; limit?: number } = {},
): Promise<FeedPost[]> {
  return (await loadPostsPage(supabase, viewerId, opts)).posts;
}

/** Same as loadPosts, and says whether older activity exists beyond the limit (so the feed can offer "Show older"). */
export async function loadPostsPage(
  supabase: SupabaseClient,
  viewerId: string,
  opts: { userId?: string; userIds?: string[]; itemId?: string; limit?: number } = {},
): Promise<{ posts: FeedPost[]; more: boolean }> {
  const limit = opts.limit ?? 40;
  let q = supabase
    .from("items")
    .select("id,user_id,source,kind,title,detail,payload,occurred_at,profiles!items_user_id_fkey(handle,display_name,avatar_url)").not("source", "in", SHELVED_IN)
    .order("occurred_at", { ascending: false })
    .limit(limit + 1);
  if (opts.itemId) q = q.eq("id", opts.itemId);
  if (opts.userId) q = q.eq("user_id", opts.userId);
  if (opts.userIds) {
    if (!opts.userIds.length) return { posts: [], more: false };
    q = q.in("user_id", opts.userIds);
  }
  const { data } = await q.returns<Row[]>();
  const all = data ?? [];
  const more = all.length > limit;
  const rows = all.slice(0, limit);
  if (!rows.length) return { posts: [], more: false };

  const ids = rows.map((r) => r.id);
  const authors = [...new Set(rows.map((r) => r.user_id))];
  // Independent lookups run together: one wait instead of five.
  const [{ data: rx }, { data: cm }, { data: caps }, tz] = await Promise.all([
    supabase.from("reactions").select("item_id,user_id,emoji").in("item_id", ids),
    // Comment counts (zero if the comments table isn't there yet).
    supabase
      .from("comments")
      .select("item_id,body,created_at,profiles!comments_user_id_fkey(display_name)")
      .in("item_id", ids)
      .order("created_at", { ascending: false })
      .returns<{ item_id: string; body: string; created_at: string; profiles: { display_name: string } | null }[]>(),
    supabase.from("item_captions").select("item_id,body").in("item_id", ids),
    viewerTz(),
  ]);
  const streaksP = loadStreaks(supabase, authors, tz);
  // Apps linked without proof are tagged. The function exists only after pending-sql/instant_link.sql; before it, nothing is tagged.
  const unvP = supabase.rpc("unverified_sources", { p_users: authors });
  const captions = new Map<string, string>((caps ?? []).map((c: { item_id: string; body: string }) => [c.item_id, c.body]));
  const commentCounts = new Map<string, number>();
  const latest = new Map<string, { name: string; body: string }>();
  for (const c of cm ?? []) {
    commentCounts.set(c.item_id, (commentCounts.get(c.item_id) ?? 0) + 1);
    // Rows arrive newest first, so the first one seen per item is the latest.
    if (!latest.has(c.item_id)) latest.set(c.item_id, { name: c.profiles?.display_name ?? "Someone", body: c.body });
  }
  const byItem = new Map<string, { emoji: string; user_id: string }[]>();
  for (const r of rx ?? []) {
    const list = byItem.get(r.item_id) ?? [];
    list.push(r);
    byItem.set(r.item_id, list);
  }

  const [streaks, { data: unv }] = await Promise.all([streaksP, unvP]);
  const unverified = new Set(((unv ?? []) as { user_id: string; source: string }[]).map((u) => `${u.user_id}:${u.source}`));
  const posts = rows.map((r) => {
    const list = byItem.get(r.id) ?? [];
    return {
      id: r.id,
      source: r.source,
      kind: r.kind,
      title: r.title,
      detail: r.detail,
      payload: r.payload ?? {},
      occurredAt: r.occurred_at,
      caption: captions.get(r.id) ?? null,
      author: {
        id: r.user_id,
        handle: r.profiles?.handle ?? "unknown",
        displayName: r.profiles?.display_name ?? "Someone",
        avatarUrl: r.profiles?.avatar_url ?? null,
        streak: streaks.get(r.user_id)?.overall.current ?? 0,
      },
      commentCount: commentCounts.get(r.id) ?? 0,
      latestComment: latest.get(r.id) ?? null,
      unverified: unverified.has(`${r.user_id}:${r.source}`) || undefined,
      reactions: [
        ...new Set([...REACTION_EMOJI, ...list.map((x) => x.emoji)]),
      ].map((emoji) => ({
        emoji,
        count: list.filter((x) => x.emoji === emoji).length,
        mine: list.some((x) => x.emoji === emoji && x.user_id === viewerId),
      })).filter((r) => (REACTION_EMOJI as readonly string[]).includes(r.emoji) || r.count > 0)
        .sort((a, b) => b.count - a.count),
    };
  });
  return { posts: dedupeMusic(posts), more };
}
