import "server-only";
import type { FeedEvent } from "../types";
import { repeatCount } from "../milestones";
import { upstreamFetch } from "@/lib/providers/polite";

export const SPOTIFY_STATE_COOKIE = "tap_spotify_state";
export const spotifyConfigured = () => Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
const SCOPE = "user-read-currently-playing user-read-recently-played";
const basic = () => `Basic ${Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString("base64")}`;

export function authorizeUrl(base: string, state: string) {
  const p = new URLSearchParams({ client_id: process.env.SPOTIFY_CLIENT_ID!, response_type: "code", redirect_uri: `${base}/api/spotify/callback`, scope: SCOPE, state, show_dialog: "true" });
  return `https://accounts.spotify.com/authorize?${p}`;
}

async function token(body: Record<string, string>): Promise<{ access_token: string; refresh_token?: string }> {
  const res = await upstreamFetch("spotify", "https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { Authorization: basic(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Spotify token ${res.status}`);
  return res.json();
}

/** Trades the sign-in code for tokens and the account's identity. */
export async function exchangeCode(code: string, base: string) {
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: `${base}/api/spotify/callback` });
  if (!t.refresh_token) throw new Error("no refresh token");
  const me = await api<{ id: string; display_name?: string }>(t.access_token, "/me");
  if (!me?.id) throw new Error("no Spotify user");
  return { refreshToken: t.refresh_token, id: me.id, name: me.display_name || me.id };
}

async function api<T>(access: string, path: string): Promise<T | null> {
  const res = await upstreamFetch("spotify", `https://api.spotify.com/v1${path}`, { headers: { Authorization: `Bearer ${access}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`Spotify ${res.status}`);
  return (await res.json()) as T;
}

interface Track { id?: string; name: string; artists?: { name: string }[]; album?: { name?: string; images?: { url: string }[] }; external_urls?: { spotify?: string } }
const shape = (t: Track) => ({
  title: t.name,
  artist: (t.artists ?? []).map((a) => a.name).join(", "),
  payload: { url: t.external_urls?.spotify ?? null, artist: (t.artists ?? []).map((a) => a.name).join(", "), album: t.album?.name ?? null, imageUrl: t.album?.images?.[1]?.url ?? t.album?.images?.[0]?.url ?? null, track: t.name },
});

const NOW_BUCKET_S = 5 * 60;

export async function fetchSpotifyEvents(refreshToken: string, now = Date.now() / 1000): Promise<FeedEvent[]> {
  const { access_token } = await token({ grant_type: "refresh_token", refresh_token: refreshToken });
  const [cur, recent] = await Promise.all([
    api<{ is_playing?: boolean; currently_playing_type?: string; item?: Track }>(access_token, "/me/player/currently-playing").catch(() => null),
    api<{ items?: { played_at: string; track: Track }[] }>(access_token, "/me/player/recently-played?limit=15"),
  ]);
  const out: FeedEvent[] = [];
  const seen = [...(cur?.is_playing && cur.currently_playing_type === "track" && cur.item ? [cur.item] : []), ...(recent?.items ?? []).map((r) => r.track)].map(shape);
  const repeat = repeatCount(seen);
  if (cur?.is_playing && cur.currently_playing_type === "track" && cur.item) {
    const s = shape(cur.item);
    if (repeat) s.payload = { ...s.payload, repeat } as typeof s.payload;
    out.push({ externalId: `np:${s.artist}:${s.title}:${Math.floor(now / NOW_BUCKET_S)}`, kind: "listening", title: s.title, detail: s.artist, payload: s.payload, occurredAt: new Date(now * 1000).toISOString() });
  }
  for (const [i, r] of (recent?.items ?? []).entries()) {
    const s = shape(r.track);
    if (repeat && i === 0 && !out.length) s.payload = { ...s.payload, repeat } as typeof s.payload;
    out.push({ externalId: `listen:${Date.parse(r.played_at) / 1000}:${s.title}`, kind: "track", title: s.title, detail: s.artist, payload: s.payload, occurredAt: r.played_at });
  }
  return out;
}
