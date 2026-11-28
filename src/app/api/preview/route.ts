import { NextResponse, type NextRequest } from "next/server";

/**
 * Finds a free 30-second preview clip for a track (artist + title). Tries Apple's iTunes Search API,
 * then Deezer's public API. Neither needs a key. Returns { url, art, source, link } or { url: null }.
 */
const norm = (s: string) => s.toLowerCase().replace(/ - .*$/, "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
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

/** Strict match: same title (ignoring brackets/punctuation) AND same artist (one contains the other). Rejects covers, remixes, karaoke. */
const BAD = /\b(karaoke|tribute|cover|remix|instrumental|originally performed|made famous|lullaby|8 bit)\b/i;
const sameTitle = (a: string, b: string) => !!a && a === b;
const sameArtist = (a: string, b: string) => !!a && !!b && (a === b || a.includes(b) || b.includes(a));
const wantsBad = (title: string, artist: string) => BAD.test(title) || BAD.test(artist);

async function itunes(artist: string, title: string): Promise<Hit | null> {
  const j = (await getJson(`https://itunes.apple.com/search?media=music&entity=song&limit=15&term=${encodeURIComponent(`${artist} ${title}`)}`)) as { results?: Record<string, string>[] } | null;
  const a = norm(artist);
  const t = norm(title);
  const allowBad = wantsBad(title, artist);
  const best = (j?.results ?? []).find((r) => https(r.previewUrl) && sameTitle(norm(r.trackName ?? ""), t) && sameArtist(norm(r.artistName ?? ""), a) && (allowBad || !BAD.test(`${r.trackName} ${r.collectionName ?? ""}`)));
  if (!best) return null;
  return { url: best.previewUrl, art: https(best.artworkUrl100?.replace("100x100", "300x300")), source: "Apple Music", link: https(best.trackViewUrl) };
}

async function deezer(artist: string, title: string): Promise<Hit | null> {
  const q = `artist:"${artist.replace(/"/g, "")}" track:"${title.replace(/"/g, "")}"`;
  const j = (await getJson(`https://api.deezer.com/search?limit=10&q=${encodeURIComponent(q)}`)) as { data?: { title?: string; preview?: string; link?: string; artist?: { name?: string }; album?: { cover_medium?: string } }[] } | null;
  const a = norm(artist);
  const t = norm(title);
  const allowBad = wantsBad(title, artist);
  const r = (j?.data ?? []).find((x) => https(x.preview) && sameTitle(norm(x.title ?? ""), t) && sameArtist(norm(x.artist?.name ?? ""), a) && (allowBad || !BAD.test(x.title ?? "")));
  const url = https(r?.preview);
  return r && url ? { url, art: https(r.album?.cover_medium), source: "Deezer", link: https(r.link) } : null;
}

export async function GET(req: NextRequest) {
  const artist = (req.nextUrl.searchParams.get("artist") ?? "").slice(0, 150).trim();
  const title = (req.nextUrl.searchParams.get("title") ?? "").slice(0, 150).trim();
  if (!title) return NextResponse.json({ url: null }, { status: 400 });
  const hit = (await itunes(artist, title)) ?? (await deezer(artist, title));
  return NextResponse.json(hit ?? { url: null }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
}
