import "server-only";

/**
 * Reddit public endpoints: no key needed. Reddit sometimes rejects datacenter traffic, so every
 * call tries a few hosts/formats before giving up. REDDIT_BASE can point at a mock for testing.
 */
const HOSTS = process.env.REDDIT_BASE ? [process.env.REDDIT_BASE] : ["https://www.reddit.com", "https://old.reddit.com"];
const UAS = [
  "Mozilla/5.0 (compatible; TapBot/0.1; +https://github.com/bg349/tap)",
  "Tap/0.1 (profile aggregator; https://github.com/bg349/tap)",
];

export interface RedditProfile {
  username: string;
  about: string;
  karma: number;
  createdAt: number | null; // unix seconds
  avatar?: string;
  url: string;
}

export interface RedditActivity {
  id: string;
  kind: "post" | "comment";
  subreddit: string;
  title: string;
  snippet: string;
  url: string;
  score: number | null;
  at: number; // ms
}

/** Returns the first non-blocked response (or the last response). Throws only if nothing was reachable. */
async function fetchAny(path: string, accept: string): Promise<Response> {
  let last: Response | null = null;
  let err: unknown;
  for (const host of HOSTS) {
    for (const ua of UAS) {
      try {
        const res = await fetch(`${host}${path}`, {
          headers: { "User-Agent": ua, Accept: accept },
          cache: "no-store",
          signal: AbortSignal.timeout(7000),
          redirect: "follow",
        });
        if (res.ok || res.status === 404) return res;
        last = res;
      } catch (e) {
        err = e;
      }
    }
  }
  if (last) return last;
  throw err ?? new Error("Reddit unreachable");
}

const clean = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

/** Public profile, or null if there is no such (or a suspended) account. Throws if Reddit can't be reached. */
export async function fetchRedditProfile(username: string): Promise<RedditProfile | null> {
  const res = await fetchAny(`/user/${encodeURIComponent(username)}/about.json`, "application/json");
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Reddit returned ${res.status}`);
  const body = (await res.json().catch(() => null)) as {
    data?: {
      name?: string; created_utc?: number; total_karma?: number; link_karma?: number; comment_karma?: number;
      icon_img?: string; snoovatar_img?: string; is_suspended?: boolean;
      subreddit?: { public_description?: string; description?: string };
    };
  } | null;
  const d = body?.data;
  if (!d?.name) throw new Error("Reddit gave an unexpected answer");
  if (d.is_suspended) return null;
  const avatar = (d.snoovatar_img || d.icon_img || "").split("?")[0];
  return {
    username: d.name,
    about: d.subreddit?.public_description || d.subreddit?.description || "",
    karma: d.total_karma ?? (d.link_karma ?? 0) + (d.comment_karma ?? 0),
    createdAt: d.created_utc ?? null,
    avatar: avatar.startsWith("https://") ? avatar : undefined,
    url: `https://www.reddit.com/user/${d.name}`,
  };
}

async function listing(username: string, what: "submitted" | "comments"): Promise<RedditActivity[]> {
  const res = await fetchAny(`/user/${encodeURIComponent(username)}/${what}.json?limit=15&raw_json=1`, "application/json");
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Reddit returned ${res.status}`);
  const body = (await res.json().catch(() => null)) as { data?: { children?: { kind: string; data: Record<string, unknown> }[] } } | null;
  const out: RedditActivity[] = [];
  for (const c of body?.data?.children ?? []) {
    const d = c.data;
    const id = String(d.name ?? d.id ?? "");
    if (!id) continue;
    const isPost = c.kind === "t3";
    out.push({
      id,
      kind: isPost ? "post" : "comment",
      subreddit: String(d.subreddit ?? ""),
      title: clean(String(isPost ? d.title ?? "" : d.link_title ?? "")),
      snippet: isPost ? clean(String(d.selftext ?? "")).slice(0, 140) : clean(String(d.body ?? "")).slice(0, 140),
      url: `https://www.reddit.com${String(d.permalink ?? "")}`,
      score: typeof d.score === "number" ? d.score : null,
      at: Number(d.created_utc ?? 0) * 1000,
    });
  }
  return out;
}

/** Fallback when the JSON listings are blocked: the Atom feed has titles, links and times. */
async function rssActivity(username: string): Promise<RedditActivity[]> {
  const res = await fetchAny(`/user/${encodeURIComponent(username)}/.rss?limit=15`, "application/atom+xml,application/xml");
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Reddit returned ${res.status}`);
  const xml = await res.text();
  const out: RedditActivity[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const id = /<id>([^<]+)<\/id>/.exec(e)?.[1];
    const title = clean(/<title[^>]*>([\s\S]*?)<\/title>/.exec(e)?.[1] ?? "");
    const link = /<link[^>]*href="([^"]+)"/.exec(e)?.[1];
    const at = Date.parse(/<updated>([^<]+)<\/updated>/.exec(e)?.[1] ?? "");
    const sub = /<category[^>]*term="([^"]+)"/.exec(e)?.[1] ?? "";
    if (!id || !link || Number.isNaN(at)) continue;
    const isComment = id.startsWith("t1_") || /\/comments\/[^/]+\/[^/]+\/[^/]+/.test(link);
    out.push({
      id,
      kind: isComment ? "comment" : "post",
      subreddit: sub,
      title: title.replace(/^\/u\/\S+ on /, ""),
      snippet: "",
      url: link,
      score: null,
      at,
    });
  }
  return out;
}

/** Recent posts and comments, newest first. Throws only when nothing at all could be read. */
export async function fetchRedditActivity(username: string): Promise<RedditActivity[]> {
  try {
    const [p, c] = await Promise.all([listing(username, "submitted"), listing(username, "comments")]);
    return [...p, ...c].sort((a, b) => b.at - a.at);
  } catch {
    return rssActivity(username);
  }
}
