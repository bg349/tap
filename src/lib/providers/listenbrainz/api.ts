import "server-only";
import type { FeedEvent } from "../types";

/** ListenBrainz (the open Last.fm alternative): public listens need no key. LISTENBRAINZ_API_BASE can point at a mock. */
const BASE = process.env.LISTENBRAINZ_API_BASE ?? "https://api.listenbrainz.org/1";
const UA = "Tap/0.1 (https://github.com/bg349/tap)";

interface RawListen {
  listened_at?: number;
  track_metadata?: {
    track_name?: string;
    artist_name?: string;
    release_name?: string;
    additional_info?: { origin_url?: string; release_mbid?: string; recording_mbid?: string };
    mbid_mapping?: { caa_id?: number; caa_release_mbid?: string; recording_mbid?: string };
  };
}

export interface LbTrack {
  title: string;
  artist: string;
  album?: string;
  url?: string;
  imageUrl?: string;
  playedAt?: number; // unix seconds; undefined while playing now
  nowPlaying: boolean;
}

export interface LbProfile {
  username: string;
  url: string;
  listenCount: number;
  tracks: LbTrack[];
}

async function get<T>(path: string): Promise<T | null> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Accept: "application/json", "User-Agent": UA },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`ListenBrainz returned ${res.status}`);
  return (await res.json()) as T;
}

function toTrack(l: RawListen, nowPlaying: boolean): LbTrack | null {
  const m = l.track_metadata;
  if (!m?.track_name || !m.artist_name) return null;
  const caa = m.mbid_mapping?.caa_id && m.mbid_mapping.caa_release_mbid;
  const mbid = m.mbid_mapping?.recording_mbid ?? m.additional_info?.recording_mbid;
  const origin = m.additional_info?.origin_url;
  return {
    title: m.track_name,
    artist: m.artist_name,
    album: m.release_name || undefined,
    url: origin && /^https:\/\//.test(origin) ? origin : mbid ? `https://musicbrainz.org/recording/${mbid}` : undefined,
    imageUrl: caa ? `https://coverartarchive.org/release/${m.mbid_mapping!.caa_release_mbid}/${m.mbid_mapping!.caa_id}-250.jpg` : undefined,
    playedAt: nowPlaying ? undefined : l.listened_at,
    nowPlaying,
  };
}

/** Null when there is no such user. Throws if ListenBrainz can't be reached. */
export async function fetchLbProfile(username: string): Promise<LbProfile | null> {
  const u = encodeURIComponent(username);
  const count = await get<{ payload?: { count?: number } }>(`/user/${u}/listen-count`);
  if (!count) return null;
  const [recent, now] = await Promise.all([
    get<{ payload?: { listens?: RawListen[] } }>(`/user/${u}/listens?count=15`),
    get<{ payload?: { listens?: RawListen[] } }>(`/user/${u}/playing-now`).catch(() => null),
  ]);
  const tracks: LbTrack[] = [];
  for (const l of now?.payload?.listens ?? []) { const t = toTrack(l, true); if (t) tracks.push(t); }
  for (const l of recent?.payload?.listens ?? []) { const t = toTrack(l, false); if (t) tracks.push(t); }
  return { username, url: `https://listenbrainz.org/user/${u}/`, listenCount: count.payload?.count ?? 0, tracks };
}

const WINDOW_S = 24 * 3600;
const NOW_BUCKET_S = 5 * 60;

export function eventsFromLb(tracks: LbTrack[], now = Date.now() / 1000): FeedEvent[] {
  const out: FeedEvent[] = [];
  for (const t of tracks) {
    const payload = { url: t.url ?? null, artist: t.artist, album: t.album ?? null, imageUrl: t.imageUrl ?? null, track: t.title };
    if (t.nowPlaying) {
      out.push({ externalId: `np:${t.artist}:${t.title}:${Math.floor(now / NOW_BUCKET_S)}`, kind: "listening", title: t.title, detail: t.artist, payload, occurredAt: new Date(now * 1000).toISOString() });
    } else if (t.playedAt && t.playedAt >= now - WINDOW_S) {
      out.push({ externalId: `listen:${t.playedAt}:${t.title}`, kind: "track", title: t.title, detail: t.artist, payload, occurredAt: new Date(t.playedAt * 1000).toISOString() });
    }
  }
  return out.slice(0, 15);
}
