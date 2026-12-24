import "server-only";
import type { FeedEvent } from "../types";
import { repeatCount } from "../milestones";
import { upstreamFetch } from "@/lib/providers/polite";

/** ListenBrainz (the open Last.fm alternative): public listens need no key. LISTENBRAINZ_API_BASE can point at a mock. */
const BASE = process.env.LISTENBRAINZ_API_BASE ?? "https://api.listenbrainz.org/1";
/** How far back each read looks. Wide on purpose: if a few runs were missed, the songs are caught up on the next one. */
const WINDOW_S = 48 * 3600;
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
  const res = await upstreamFetch("listenbrainz", `${BASE}${path}`, {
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

const norm = (s: string) => s.toLowerCase().replace(/ - .*$/, "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Tracks ListenBrainz has no cover for (unmatched releases): look the cover up on Apple Music, then Deezer. Strict artist + title match. */
async function coverFor(artist: string, title: string): Promise<string | undefined> {
  const a = norm(artist);
  const t = norm(title);
  const ok = (x: string, y: string) => !!x && !!y && (x === y || x.includes(y) || y.includes(x));
  try {
    const r = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=10&term=${encodeURIComponent(`${artist} ${title}`)}`, { signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } });
    const j = r.ok ? ((await r.json()) as { results?: Record<string, string>[] }) : null;
    const hit = j?.results?.find((x) => norm(x.trackName ?? "") === t && ok(norm(x.artistName ?? ""), a) && x.artworkUrl100?.startsWith("https://"));
    if (hit) return hit.artworkUrl100.replace("100x100", "300x300");
  } catch {}
  try {
    const q = `artist:"${artist.replace(/"/g, "")}" track:"${title.replace(/"/g, "")}"`;
    const r = await fetch(`https://api.deezer.com/search?limit=5&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } });
    const j = r.ok ? ((await r.json()) as { data?: { title?: string; artist?: { name?: string }; album?: { cover_medium?: string } }[] }) : null;
    const hit = j?.data?.find((x) => norm(x.title ?? "") === t && ok(norm(x.artist?.name ?? ""), a) && x.album?.cover_medium?.startsWith("https://"));
    if (hit) return hit.album!.cover_medium;
  } catch {}
  return undefined;
}

async function fillMissingArt(tracks: LbTrack[]) {
  const missing = tracks.filter((t) => !t.imageUrl).slice(0, 8); // newest first
  await Promise.all(missing.map(async (t) => { t.imageUrl = await coverFor(t.artist, t.title); }));
}

/** Null when there is no such user. Throws if ListenBrainz can't be reached. */
export async function fetchLbProfile(username: string): Promise<LbProfile | null> {
  const u = encodeURIComponent(username);
  const count = await get<{ payload?: { count?: number } }>(`/user/${u}/listen-count`);
  if (!count) return null;
  const [recent, now] = await Promise.all([
    get<{ payload?: { listens?: RawListen[] } }>(`/user/${u}/listens?count=100&min_ts=${Math.floor(Date.now() / 1000) - WINDOW_S}`),
    get<{ payload?: { listens?: RawListen[] } }>(`/user/${u}/playing-now`).catch(() => null),
  ]);
  const tracks: LbTrack[] = [];
  for (const l of now?.payload?.listens ?? []) { const t = toTrack(l, true); if (t) tracks.push(t); }
  for (const l of recent?.payload?.listens ?? []) { const t = toTrack(l, false); if (t) tracks.push(t); }
  await fillMissingArt(tracks);
  return { username, url: `https://listenbrainz.org/user/${u}/`, listenCount: count.payload?.count ?? 0, tracks };
}

const NOW_BUCKET_S = 5 * 60;

export function eventsFromLb(tracks: LbTrack[], now = Date.now() / 1000): FeedEvent[] {
  const out: FeedEvent[] = [];
  // Only the newest listen carries the note, and only when the same song fills 3+ of the listens we can see.
  const repeat = repeatCount(tracks.slice(0, 15));
  for (const t of tracks) {
    const payload = { url: t.url ?? null, artist: t.artist, album: t.album ?? null, imageUrl: t.imageUrl ?? null, track: t.title, ...(repeat && t === tracks[0] ? { repeat } : {}) };
    if (t.nowPlaying) {
      out.push({ externalId: `np:${t.artist}:${t.title}:${Math.floor(now / NOW_BUCKET_S)}`, kind: "listening", title: t.title, detail: t.artist, payload, occurredAt: new Date(now * 1000).toISOString() });
    } else if (t.playedAt && t.playedAt >= now - WINDOW_S) {
      out.push({ externalId: `listen:${t.playedAt}:${t.title}`, kind: "track", title: t.title, detail: t.artist, payload, occurredAt: new Date(t.playedAt * 1000).toISOString() });
    }
  }
  return out.slice(0, 60);
}
