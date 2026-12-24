import "server-only";
import { upstreamFetch } from "@/lib/providers/polite";

/**
 * YouTube without an API key: the channel page gives the name, picture and description, and the
 * public RSS feed lists the newest uploads. YOUTUBE_BASE can point at a mock for testing.
 */
const BASE = process.env.YOUTUBE_BASE ?? "https://www.youtube.com";
const UA = "Mozilla/5.0 (compatible; TapApp/1.0; +https://github.com/bg349/tap)";

export interface YtVideo {
  id: string;
  title: string;
  publishedAt: string;
  views: number | null;
  url: string;
  thumb: string;
}

export interface YtChannel {
  channelId: string;
  handle: string | null;
  name: string;
  description: string; // the short form YouTube puts in the page's meta tags
  avatar: string | null;
  url: string;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'");

/** Reads only the top of a (very large) page, stopping once the meta tags we need have arrived. */
async function readHead(url: string): Promise<{ status: number; html: string }> {
  const res = await upstreamFetch("youtube", url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", Cookie: "CONSENT=YES+1" }, cache: "no-store", signal: AbortSignal.timeout(9000) });
  if (!res.ok || !res.body) return { status: res.status, html: "" };
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let html = "";
  let enough = false;
  while (html.length < 1_500_000) {
    const { done, value } = await reader.read();
    if (done) break;
    html += dec.decode(value, { stream: true });
    // The tags we need sit inside a very large <head>; stop as soon as they have all arrived.
    if (enough || html.includes("</head>")) break;
    enough = html.includes('rel="canonical"') && html.includes("og:description") && html.includes("og:image"); // one more chunk, so the last tag is whole
  }
  await reader.cancel().catch(() => {});
  return { status: res.status, html };
}

const meta = (html: string, prop: string) => {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]+content="([^"]*)"`, "i")) ?? html.match(new RegExp(`<meta[^>]+content="([^"]*)"[^>]+(?:property|name)="${prop}"`, "i"));
  return m ? decode(m[1]) : "";
};

/** Accepts @handle, a channel URL or a UC… channel id. Returns the page path to read, or null. */
function pathFor(account: string): string | null {
  if (/^UC[\w-]{22}$/.test(account)) return `/channel/${account}`;
  const h = account.replace(/^@/, "");
  return /^[\w.-]{3,30}$/.test(h) ? `/@${h}` : null;
}

/** Channel info, or null if there's no such channel. Throws if YouTube can't be reached. */
export async function fetchYtChannel(account: string): Promise<YtChannel | null> {
  const path = pathFor(account);
  if (!path) return null;
  const { status, html } = await readHead(`${BASE}${path}`);
  if (status === 404) return null;
  if (!html) throw new Error(`YouTube returned ${status}`);
  const channelId = html.match(/<link[^>]+rel="canonical"[^>]+href="[^"]*\/channel\/(UC[\w-]{22})"/i)?.[1] ?? html.match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1];
  const name = meta(html, "og:title");
  if (!channelId || !name) return null;
  return {
    channelId,
    handle: path.startsWith("/@") ? `@${path.slice(2)}` : null,
    name,
    description: meta(html, "og:description") || meta(html, "description"),
    avatar: meta(html, "og:image") || null,
    url: `https://www.youtube.com/channel/${channelId}`,
  };
}

/** Newest uploads for a channel id (about 15), newest first. */
export async function fetchYtVideos(channelId: string): Promise<YtVideo[]> {
  const res = await upstreamFetch("youtube", `${BASE}/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`, { headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(9000) });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`YouTube feed returned ${res.status}`);
  const xml = await res.text();
  const out: YtVideo[] = [];
  for (const e of xml.split("<entry>").slice(1)) {
    const id = e.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
    const title = e.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    const published = e.match(/<published>([^<]+)<\/published>/)?.[1];
    if (!id || !title || !published) continue;
    const views = e.match(/<media:statistics[^>]*views="(\d+)"/)?.[1];
    out.push({ id, title: decode(title).trim(), publishedAt: published, views: views ? Number(views) : null, url: `https://www.youtube.com/watch?v=${id}`, thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` });
  }
  return out;
}
