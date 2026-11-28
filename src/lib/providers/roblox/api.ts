import "server-only";

/**
 * Roblox public web APIs: no key. Username -> id, profile (description holds the verification
 * code), avatar headshot, friend count, and recently earned badges as the activity feed.
 * ROBLOX_BASE_DOMAIN can point at a mock host pattern for testing (default "roblox.com").
 */
const DOMAIN = process.env.ROBLOX_BASE_DOMAIN ?? "roblox.com";
const host = (sub: string) => `https://${sub}.${DOMAIN}`;
const UA = "Tap/0.1 (profile aggregator; https://github.com/bg349/tap)";

export interface RobloxProfile {
  id: number;
  username: string;
  displayName: string;
  description: string;
  avatar?: string;
  url: string;
  friends: number | null;
  createdAt: number | null; // unix seconds
}

export interface RobloxBadge { id: string; name: string; description: string; url: string; at: number }

async function rb(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), ...init, headers: { "User-Agent": UA, Accept: "application/json", ...(init?.headers ?? {}) } });
}

async function idFor(username: string): Promise<number | null> {
  const res = await rb(`${host("users")}/v1/usernames/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: true }),
  });
  if (!res.ok) throw new Error(`Roblox returned ${res.status}`);
  const body = (await res.json().catch(() => null)) as { data?: { id: number }[] } | null;
  return body?.data?.[0]?.id ?? null;
}

/** Public profile, or null if there is no such (or a banned) user. Throws if Roblox can't be reached. */
export async function fetchRobloxProfile(username: string): Promise<RobloxProfile | null> {
  const id = await idFor(username);
  if (!id) return null;
  const [u, thumb, friends] = await Promise.all([
    rb(`${host("users")}/v1/users/${id}`),
    rb(`${host("thumbnails")}/v1/users/avatar-headshot?userIds=${id}&size=150x150&format=Png`).catch(() => null),
    rb(`${host("friends")}/v1/users/${id}/friends/count`).catch(() => null),
  ]);
  if (u.status === 404) return null;
  if (!u.ok) throw new Error(`Roblox returned ${u.status}`);
  const d = (await u.json().catch(() => null)) as { name?: string; displayName?: string; description?: string; created?: string; isBanned?: boolean } | null;
  if (!d?.name) throw new Error("Roblox gave an unexpected answer");
  if (d.isBanned) return null;
  const img = thumb?.ok ? ((await thumb.json().catch(() => null)) as { data?: { imageUrl?: string }[] } | null)?.data?.[0]?.imageUrl : undefined;
  const fc = friends?.ok ? ((await friends.json().catch(() => null)) as { count?: number } | null)?.count : undefined;
  const created = Date.parse(d.created ?? "");
  return {
    id,
    username: d.name,
    displayName: d.displayName || d.name,
    description: d.description ?? "",
    avatar: img?.startsWith("https://") ? img : undefined,
    url: `https://www.roblox.com/users/${id}/profile`,
    friends: typeof fc === "number" ? fc : null,
    createdAt: Number.isNaN(created) ? null : Math.floor(created / 1000),
  };
}

/** Badges earned recently (a badge is awarded when you hit a goal inside an experience), newest first. */
export async function fetchRobloxBadges(userId: number): Promise<RobloxBadge[]> {
  const res = await rb(`${host("badges")}/v1/users/${userId}/badges?limit=25&sortOrder=Desc`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Roblox returned ${res.status}`);
  const body = (await res.json().catch(() => null)) as { data?: { id: number; name?: string; description?: string }[] } | null;
  const list = body?.data ?? [];
  if (!list.length) return [];
  const dres = await rb(`${host("badges")}/v1/users/${userId}/badges/awarded-dates?badgeIds=${list.map((b) => b.id).join(",")}`);
  if (!dres.ok) throw new Error(`Roblox returned ${dres.status}`);
  const dates = new Map(((await dres.json().catch(() => null)) as { data?: { badgeId: number; awardedDate: string }[] } | null)?.data?.map((x) => [x.badgeId, Date.parse(x.awardedDate)]) ?? []);
  return list
    .map((b) => ({
      id: String(b.id),
      name: b.name ?? "A badge",
      description: (b.description ?? "").replace(/\s+/g, " ").trim().slice(0, 120),
      url: `https://www.roblox.com/badges/${b.id}`,
      at: dates.get(b.id) ?? NaN,
    }))
    .filter((b) => !Number.isNaN(b.at))
    .sort((a, b) => b.at - a.at);
}
