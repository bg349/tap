import "server-only";

/** Hacker News: the official Firebase API for the profile, Algolia's public search for recent activity. No key needed. */
const FIREBASE = process.env.HN_API_BASE ?? "https://hacker-news.firebaseio.com/v0";
const ALGOLIA = process.env.HN_SEARCH_BASE ?? "https://hn.algolia.com/api/v1";

export interface HnProfile {
  username: string;
  about: string;
  karma: number;
  createdAt: number | null; // unix seconds
  url: string;
}

export interface HnItem {
  id: string;
  kind: "story" | "comment";
  title: string; // story title, or the thread a comment was left on
  text: string;
  points: number;
  createdAt: string;
  url: string;
}

const get = (url: string) => fetch(url, { headers: { Accept: "application/json", "User-Agent": "Tap/0.1 (https://github.com/bg349/tap)" }, cache: "no-store", signal: AbortSignal.timeout(8000) });

/** Public profile, or null if there's no such user. Throws if HN can't be reached. */
export async function fetchHnProfile(name: string): Promise<HnProfile | null> {
  const res = await get(`${FIREBASE}/user/${encodeURIComponent(name)}.json`);
  if (!res.ok) throw new Error(`Hacker News returned ${res.status}`);
  const p = (await res.json().catch(() => null)) as { id?: string; about?: string; karma?: number; created?: number } | null;
  if (!p?.id) return null; // Firebase answers null for unknown users
  return { username: p.id, about: p.about ?? "", karma: p.karma ?? 0, createdAt: p.created ?? null, url: `https://news.ycombinator.com/user?id=${encodeURIComponent(p.id)}` };
}

const strip = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

/** Latest submissions and comments. */
export async function fetchHnActivity(name: string): Promise<HnItem[]> {
  const res = await get(`${ALGOLIA}/search_by_date?tags=${encodeURIComponent(`(story,comment),author_${name}`)}&hitsPerPage=12`);
  if (!res.ok) throw new Error(`Hacker News search returned ${res.status}`);
  const d = (await res.json()) as { hits?: { objectID?: string; _tags?: string[]; title?: string | null; story_title?: string | null; comment_text?: string | null; points?: number | null; created_at?: string }[] };
  const out: HnItem[] = [];
  for (const h of d.hits ?? []) {
    if (!h.objectID || !h.created_at) continue;
    const isComment = h._tags?.includes("comment");
    out.push({
      id: h.objectID,
      kind: isComment ? "comment" : "story",
      title: (isComment ? h.story_title : h.title) ?? "",
      text: isComment ? strip(h.comment_text ?? "") : "",
      points: h.points ?? 0,
      createdAt: h.created_at,
      url: `https://news.ycombinator.com/item?id=${h.objectID}`,
    });
  }
  return out;
}
