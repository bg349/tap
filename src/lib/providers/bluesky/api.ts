import "server-only";
import { upstreamFetch } from "@/lib/providers/polite";

/** Bluesky's public AppView: no key needed for public profiles and posts. BLUESKY_API_BASE can point at a mock. */
const BASE = process.env.BLUESKY_API_BASE ?? "https://public.api.bsky.app/xrpc";

export interface BskyProfile {
  handle: string;
  name: string;
  bio: string;
  avatar: string | null;
  url: string;
  followers: number;
  following: number;
  posts: number;
  createdAt: number | null; // unix seconds
}

export interface BskyPost {
  uri: string;
  text: string;
  createdAt: string;
  likes: number;
  reposts: number;
  replies: number;
  url: string;
}

async function get<T>(path: string): Promise<T | null> {
  const res = await upstreamFetch("bluesky", `${BASE}/${path}`, {
    headers: { Accept: "application/json", "User-Agent": "Tap/0.1 (https://github.com/bg349/tap)" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 400 || res.status === 404) return null; // unknown / invalid handle
  if (!res.ok) throw new Error(`Bluesky returned ${res.status}`);
  return (await res.json()) as T;
}

/** Public profile, or null if there's no such account. Throws if Bluesky can't be reached. */
export async function fetchBskyProfile(handle: string): Promise<BskyProfile | null> {
  const p = await get<{
    handle: string; displayName?: string; description?: string; avatar?: string;
    followersCount?: number; followsCount?: number; postsCount?: number; createdAt?: string;
  }>(`app.bsky.actor.getProfile?actor=${encodeURIComponent(handle)}`);
  if (!p?.handle) return null;
  const created = p.createdAt ? Date.parse(p.createdAt) : NaN;
  return {
    handle: p.handle,
    name: p.displayName?.trim() || p.handle,
    bio: p.description ?? "",
    avatar: p.avatar ?? null,
    url: `https://bsky.app/profile/${p.handle}`,
    followers: p.followersCount ?? 0,
    following: p.followsCount ?? 0,
    posts: p.postsCount ?? 0,
    createdAt: Number.isFinite(created) ? Math.floor(created / 1000) : null,
  };
}

/** The account's own recent posts (no replies, no reposts). */
export async function fetchBskyPosts(handle: string): Promise<BskyPost[]> {
  const d = await get<{
    feed?: { reason?: unknown; post?: { uri?: string; author?: { handle?: string }; record?: { text?: string; createdAt?: string }; likeCount?: number; repostCount?: number; replyCount?: number } }[];
  }>(`app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(handle)}&filter=posts_no_replies&limit=12`);
  const out: BskyPost[] = [];
  for (const f of d?.feed ?? []) {
    const p = f.post;
    if (f.reason || !p?.uri || !p.record?.createdAt) continue; // reposts carry a reason
    const rkey = p.uri.split("/").pop();
    out.push({
      uri: p.uri,
      text: (p.record.text ?? "").trim(),
      createdAt: p.record.createdAt,
      likes: p.likeCount ?? 0,
      reposts: p.repostCount ?? 0,
      replies: p.replyCount ?? 0,
      url: `https://bsky.app/profile/${p.author?.handle ?? handle}/post/${rkey}`,
    });
  }
  return out;
}
