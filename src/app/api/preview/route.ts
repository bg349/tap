import { NextResponse, type NextRequest } from "next/server";

/**
 * Finds a free 30-second preview clip for a track (artist + title). Tries Apple's iTunes Search API,
 * then Deezer's public API. Neither needs a key. Returns { url, art, source, link } or { url: null }.
 */
const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const https = (u: unknown): string | null => (typeof u === "string" && u.startsWith("https://") ? u : null);

async function getJson(url: string): Promise<unknown> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

type Hit = { url: string; art: string | null; source: string; link: string | null };

async function itunes(artist: string, title: string): Promise<Hit | null> {
  const j = (await getJson(`https://itunes.apple.com/search?media=music&entity=song&limit=8&term=${encodeURIComponent(`${artist} ${title}`)}`)) as { results?: Record<string, string>[] } | null;
  const a = norm(artist);
  const t = norm(title);
  const rows = (j?.results ?? []).filter((r) => https(r.previewUrl));
  const best = rows.find((r) => norm(r.artistName ?? "").includes(a) || a.includes(norm(r.artistName ?? ""))) ?? null;
  if (!best || !(norm(best.trackName ?? "").includes(t) || t.includes(norm(best.trackName ?? "")))) return null;
  return { url: best.previewUrl, art: https(best.artworkUrl100?.replace("100x100", "300x300")), source: "Apple Music", link: https(best.trackViewUrl) };
}

async function deezer(artist: string, title: string): Promise<Hit | null> {
  const q = `artist:"${artist.replace(/"/g, "")}" track:"${title.replace(/"/g, "")}"`;
  const j = (await getJson(`https://api.deezer.com/search?limit=1&q=${encodeURIComponent(q)}`)) as { data?: { preview?: string; link?: string; album?: { cover_medium?: string } }[] } | null;
  const r = j?.data?.[0];
  const url = https(r?.preview);
  return url ? { url, art: https(r?.album?.cover_medium), source: "Deezer", link: https(r?.link) } : null;
}

export async function GET(req: NextRequest) {
  const artist = (req.nextUrl.searchParams.get("artist") ?? "").slice(0, 150).trim();
  const title = (req.nextUrl.searchParams.get("title") ?? "").slice(0, 150).trim();
  if (!title) return NextResponse.json({ url: null }, { status: 400 });
  const hit = (await itunes(artist, title)) ?? (await deezer(artist, title));
  return NextResponse.json(hit ?? { url: null }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
}
