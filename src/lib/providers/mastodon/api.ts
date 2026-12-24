import "server-only";
import { RateLimitedError, upstreamFetch } from "@/lib/providers/polite";

/** Mastodon (and compatible servers): public profile + posts, no key. Account is "user@instance.tld". */
const UA = "Tap/0.1 (https://github.com/bg349/tap)";

export interface MastoProfile {
  acct: string; // user@host
  host: string;
  id: string;
  name: string;
  bio: string; // plain text incl. profile field values
  avatar: string | null;
  url: string;
  followers: number;
  following: number;
  posts: number;
  createdAt: number | null;
}

export interface MastoPost { id: string; text: string; createdAt: string; url: string; likes: number; boosts: number }

/** user@host only; host must be a plain public domain (no IPs, ports, or internal names). */
export function parseAcct(input: string): { user: string; host: string } | null {
  const m = input.trim().replace(/^@/, "").match(/^([A-Za-z0-9_.-]{1,60})@((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})$/i);
  if (!m) return null;
  const host = m[2].toLowerCase();
  if (/^(localhost|.*\.(local|internal|localhost|test|example|invalid))$/.test(host)) return null;
  return { user: m[1], host };
}

export const stripHtml = (h: string) =>
  h.replace(/<br\s*\/?>|<\/p>/gi, " ").replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ").trim();

async function get<T>(host: string, path: string): Promise<T | null> {
  const res = await upstreamFetch(`mastodon:${host}`, `https://${host}${path}`, {
    headers: { Accept: "application/json", "User-Agent": UA },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw new Error(`Mastodon returned ${res.status}`);
  return (await res.json()) as T;
}

export async function fetchMastoProfile(acct: string): Promise<MastoProfile | null> {
  const p = parseAcct(acct);
  if (!p) return null;
  let a;
  try {
    a = await get<{
      id: string; username: string; display_name?: string; note?: string; avatar?: string; url?: string;
      followers_count?: number; following_count?: number; statuses_count?: number; created_at?: string;
      fields?: { name?: string; value?: string }[];
    }>(p.host, `/api/v1/accounts/lookup?acct=${encodeURIComponent(p.user)}`);
  } catch (e) {
    // A host that isn't a Mastodon server at all (DNS failure / refusal) reads as "no such account"; 5xx/429/timeouts stay errors.
    if (e instanceof RateLimitedError) { if (/unreachable \(TypeError\)/.test(e.message)) return null; throw e; }
    if (e instanceof Error && /^Mastodon returned (5|429)/.test(e.message)) throw e;
    if (e instanceof Error && /Mastodon returned/.test(e.message)) return null;
    if (e instanceof Error && /timeout|abort/i.test(e.message)) throw e;
    return null;
  }
  if (!a?.id) return null;
  const created = a.created_at ? Date.parse(a.created_at) : NaN;
  return {
    acct: `${a.username}@${p.host}`.toLowerCase(),
    host: p.host,
    id: a.id,
    name: a.display_name?.trim() || a.username,
    bio: [stripHtml(a.note ?? ""), ...(a.fields ?? []).map((f) => stripHtml(f.value ?? ""))].join(" "),
    avatar: a.avatar && /^https:\/\//.test(a.avatar) ? a.avatar : null,
    url: a.url && /^https:\/\//.test(a.url) ? a.url : `https://${p.host}/@${a.username}`,
    followers: a.followers_count ?? 0,
    following: a.following_count ?? 0,
    posts: a.statuses_count ?? 0,
    createdAt: Number.isFinite(created) ? Math.floor(created / 1000) : null,
  };
}

export async function fetchMastoPosts(profile: MastoProfile): Promise<MastoPost[]> {
  const d = await get<{
    id: string; created_at: string; content?: string; spoiler_text?: string; url?: string; visibility?: string;
    favourites_count?: number; reblogs_count?: number;
  }[]>(profile.host, `/api/v1/accounts/${encodeURIComponent(profile.id)}/statuses?limit=12&exclude_replies=true&exclude_reblogs=true`);
  const out: MastoPost[] = [];
  for (const s of d ?? []) {
    if (s.visibility && s.visibility !== "public" && s.visibility !== "unlisted") continue;
    const text = s.spoiler_text?.trim() ? `CW: ${s.spoiler_text.trim()}` : stripHtml(s.content ?? "");
    if (!text) continue;
    out.push({ id: s.id, text, createdAt: s.created_at, url: s.url && /^https:\/\//.test(s.url) ? s.url : profile.url, likes: s.favourites_count ?? 0, boosts: s.reblogs_count ?? 0 });
  }
  return out;
}
