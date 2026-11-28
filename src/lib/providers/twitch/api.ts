import "server-only";

/**
 * Twitch Helix with an app access token (client-credentials). Registering the app is free and
 * instant (no review); it only needs TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET. Everything we read
 * (bio, live status, clips, past broadcasts) is public. Follower counts need a user login, so skipped.
 * TWITCH_API_BASE / TWITCH_AUTH_BASE can point at a mock for testing.
 */
const API = process.env.TWITCH_API_BASE ?? "https://api.twitch.tv/helix";
const AUTH = process.env.TWITCH_AUTH_BASE ?? "https://id.twitch.tv/oauth2/token";

export const twitchEnabled = () => Boolean(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET);

export interface TwitchProfile {
  id: string;
  login: string;
  displayName: string;
  bio: string;
  avatar?: string;
  createdAt: number | null; // unix seconds
  broadcasterType: string; // "", "affiliate" or "partner"
  url: string;
  live: { title: string; game: string; viewers: number; startedAt: number } | null;
}

export interface TwitchClip { id: string; title: string; url: string; views: number; game: string; at: number; thumb?: string }
export interface TwitchVideo { id: string; title: string; url: string; views: number; seconds: number; at: number }

let token: { value: string; exp: number } | null = null;

async function appToken(force = false): Promise<string> {
  if (!force && token && token.exp > Date.now() + 60_000) return token.value;
  const res = await fetch(AUTH, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.TWITCH_CLIENT_ID ?? "",
      client_secret: process.env.TWITCH_CLIENT_SECRET ?? "",
      grant_type: "client_credentials",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`Twitch auth ${res.status}`);
  const body = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error("Twitch gave no token");
  token = { value: body.access_token, exp: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return token.value;
}

async function helix<T>(path: string): Promise<T[]> {
  if (!twitchEnabled()) throw new Error("Twitch isn't configured");
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${API}${path}`, {
      headers: { Authorization: `Bearer ${await appToken(attempt > 0)}`, "Client-Id": process.env.TWITCH_CLIENT_ID ?? "" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 401 && attempt === 0) continue; // token revoked; fetch a fresh one once
    if (!res.ok) throw new Error(`Twitch returned ${res.status}`);
    return ((await res.json()) as { data?: T[] }).data ?? [];
  }
  throw new Error("Twitch auth failed");
}

/** Public profile + live status, or null if there is no such (or a banned) channel. Throws if Twitch can't be reached. */
export async function fetchTwitchProfile(login: string): Promise<TwitchProfile | null> {
  const [u] = await helix<{
    id: string; login: string; display_name: string; description: string;
    profile_image_url: string; created_at: string; broadcaster_type: string;
  }>(`/users?login=${encodeURIComponent(login)}`);
  if (!u) return null;
  const [s] = await helix<{ title: string; game_name: string; viewer_count: number; started_at: string; type: string }>(
    `/streams?user_id=${u.id}`,
  ).catch(() => []);
  const created = Date.parse(u.created_at);
  return {
    id: u.id,
    login: u.login,
    displayName: u.display_name,
    bio: u.description ?? "",
    avatar: u.profile_image_url?.startsWith("https://") ? u.profile_image_url : undefined,
    createdAt: Number.isNaN(created) ? null : Math.floor(created / 1000),
    broadcasterType: u.broadcaster_type ?? "",
    url: `https://www.twitch.tv/${u.login}`,
    live: s && s.type === "live" ? { title: s.title, game: s.game_name, viewers: s.viewer_count, startedAt: Date.parse(s.started_at) } : null,
  };
}

/** Clips made of this channel since a date, newest first. */
export async function fetchTwitchClips(userId: string, sinceMs: number): Promise<TwitchClip[]> {
  const rows = await helix<{ id: string; title: string; url: string; view_count: number; created_at: string; thumbnail_url?: string }>(
    `/clips?broadcaster_id=${userId}&first=10&started_at=${encodeURIComponent(new Date(sinceMs).toISOString())}`,
  );
  return rows
    .map((c) => ({ id: c.id, title: c.title, url: c.url, views: c.view_count, game: "", at: Date.parse(c.created_at), thumb: c.thumbnail_url }))
    .filter((c) => !Number.isNaN(c.at))
    .sort((a, b) => b.at - a.at);
}

const seconds = (d: string) => {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(d);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
};

/** Past broadcasts (saved VODs), newest first. */
export async function fetchTwitchVideos(userId: string): Promise<TwitchVideo[]> {
  const rows = await helix<{ id: string; title: string; url: string; view_count: number; created_at: string; duration: string }>(
    `/videos?user_id=${userId}&type=archive&first=10`,
  );
  return rows
    .map((v) => ({ id: v.id, title: v.title, url: v.url, views: v.view_count, seconds: seconds(v.duration), at: Date.parse(v.created_at) }))
    .filter((v) => !Number.isNaN(v.at));
}
