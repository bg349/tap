import "server-only";
import { upstreamFetch } from "@/lib/providers/polite";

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

/** Roblox now answers the badges API with 401 unless the caller is signed in, so those calls carry the same throwaway-account cookie as presence. */
const needsAuth = (url: string) => url.startsWith(host("badges"));
async function rb(url: string, init?: RequestInit): Promise<Response> {
  const cookie = process.env.ROBLOX_SECURITY_COOKIE;
  const auth: Record<string, string> = cookie && needsAuth(url) ? { Cookie: `.ROBLOSECURITY=${cookie}` } : {};
  return upstreamFetch("roblox", url, { ...init, headers: { "User-Agent": UA, Accept: "application/json", ...auth, ...(init?.headers ?? {}) } });
}

const idCache = new Map<string, number>();
export async function idFor(username: string): Promise<number | null> {
  const hit = idCache.get(username.toLowerCase());
  if (hit) return hit;
  const id = await idForUncached(username);
  if (id) idCache.set(username.toLowerCase(), id);
  return id;
}

async function idForUncached(username: string): Promise<number | null> {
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
const badgeCache = new Map<number, { at: number; v: RobloxBadge[] }>();
export async function fetchRobloxBadges(userId: number): Promise<RobloxBadge[]> {
  const c = badgeCache.get(userId);
  if (c && Date.now() - c.at < 5 * 60_000) return c.v;
  const v = await fetchRobloxBadgesUncached(userId);
  badgeCache.set(userId, { at: Date.now(), v });
  return v;
}

async function fetchRobloxBadgesUncached(userId: number): Promise<RobloxBadge[]> {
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

export interface RobloxSession { universeId: number; name: string; url: string; image?: string; start: number; end: number; badges: number }

/**
 * Roblox has no public "recently played" list, so sessions are inferred from badges: badges
 * earned in the same game within 30 minutes of each other count as one session, and its length
 * is first badge to last (so it is approximate, and a session with no badge never appears).
 */
const gameCache = new Map<string, { id: number; name: string; place?: number } | null>();
/** The game a badge was awarded in, if its details were already looked up (by fetchRobloxSessions); no extra request. */
export function badgeGame(badgeId: string): { universeId: number; name: string; place?: number } | null {
  const g = gameCache.get(badgeId);
  return g ? { universeId: g.id, name: g.name, place: g.place } : null;
}

export async function fetchRobloxSessions(badges: RobloxBadge[]): Promise<RobloxSession[]> {
  const recent = badges.slice(0, 20);
  const info = await Promise.all(
    recent.map(async (b) => {
      try {
        if (gameCache.has(b.id)) { const g = gameCache.get(b.id); return g ? { b, ...g } : null; }
        const r = await rb(`${host("badges")}/v1/badges/${b.id}`);
        if (!r.ok) return null;
        const d = (await r.json().catch(() => null)) as { awardingUniverse?: { id?: number; name?: string; rootPlaceId?: number } } | null;
        const u = d?.awardingUniverse;
        const g = u?.id && u.name ? { id: u.id, name: u.name, place: u.rootPlaceId } : null;
        gameCache.set(b.id, g);
        return g ? { b, ...g } : null;
      } catch { return null; }
    }),
  );
  const byGame = new Map<number, { name: string; place?: number; times: number[] }>();
  for (const x of info) {
    if (!x) continue;
    const g = byGame.get(x.id) ?? { name: x.name, place: x.place, times: [] };
    g.times.push(x.b.at);
    byGame.set(x.id, g);
  }
  const GAP = 30 * 60_000;
  const out: RobloxSession[] = [];
  for (const [id, g] of byGame) {
    const ts = g.times.sort((a, b) => a - b);
    let start = ts[0], last = ts[0], n = 1;
    const push = () => out.push({ universeId: id, name: g.name, url: g.place ? `https://www.roblox.com/games/${g.place}` : `https://www.roblox.com/games/${id}`, start, end: last, badges: n });
    for (const t of ts.slice(1)) {
      if (t - last > GAP) { push(); start = t; n = 0; }
      last = t; n++;
    }
    push();
  }
  if (out.length) {
    const ids = [...new Set(out.map((o) => o.universeId))].join(",");
    try {
      const r = await rb(`${host("thumbnails")}/v1/games/icons?universeIds=${ids}&size=150x150&format=Png`);
      const d = r.ok ? ((await r.json().catch(() => null)) as { data?: { targetId: number; imageUrl?: string }[] } | null) : null;
      const m = new Map(d?.data?.map((x) => [x.targetId, x.imageUrl]) ?? []);
      for (const o of out) { const u = m.get(o.universeId); if (u?.startsWith("https://")) o.image = u; }
    } catch { /* icons are optional */ }
  }
  return out.sort((a, b) => b.end - a.end);
}

/**
 * Live "playing now". Roblox only answers presence for a signed-in caller, so this needs
 * ROBLOX_SECURITY_COOKIE (a throwaway Roblox account's .ROBLOSECURITY) in the environment.
 * Without it, or if Roblox refuses, the state is "unknown" (which never ends a session).
 */
export type RobloxPresence = { state: "playing"; game: string; key: string; url?: string; universeId?: number; placeId?: number } | { state: "offline" } | { state: "unknown" };

export async function fetchRobloxPresence(userId: number): Promise<RobloxPresence> {
  const cookie = process.env.ROBLOX_SECURITY_COOKIE;
  if (!cookie) return { state: "unknown" };
  try {
    const res = await rb(`${host("presence")}/v1/presence/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `.ROBLOSECURITY=${cookie}` },
      body: JSON.stringify({ userIds: [userId] }),
    });
    if (!res.ok) return { state: "unknown" };
    const p = ((await res.json().catch(() => null)) as { userPresences?: { userPresenceType?: number; lastLocation?: string; rootPlaceId?: number | null; universeId?: number | null }[] } | null)?.userPresences?.[0];
    if (!p) return { state: "unknown" };
    if (p.userPresenceType !== 2 || !p.lastLocation) return { state: "offline" }; // 2 = in a game
    return { state: "playing", game: p.lastLocation, key: String(p.rootPlaceId ?? p.lastLocation), url: p.rootPlaceId ? `https://www.roblox.com/games/${p.rootPlaceId}` : undefined, universeId: p.universeId ?? undefined, placeId: p.rootPlaceId ?? undefined };
  } catch { return { state: "unknown" }; }
}

/** A game's own icon (square), looked up by universe id, or by place id when presence gave no universe. Null if unavailable. */
const iconCache = new Map<string, string | null>();
export async function fetchGameIcon(universeId?: number, placeId?: number): Promise<string | null> {
  const k = `${universeId ?? ""}:${placeId ?? ""}`;
  if (iconCache.has(k)) return iconCache.get(k) ?? null;
  let out: string | null = null;
  try {
    let uid = universeId;
    if (!uid && placeId) {
      const r = await rb(`https://apis.${DOMAIN}/universes/v1/places/${placeId}/universe`);
      uid = r.ok ? ((await r.json().catch(() => null)) as { universeId?: number } | null)?.universeId ?? undefined : undefined;
    }
    if (uid) {
      const r = await rb(`${host("thumbnails")}/v1/games/icons?universeIds=${uid}&size=150x150&format=Png`);
      const u = r.ok ? ((await r.json().catch(() => null)) as { data?: { imageUrl?: string }[] } | null)?.data?.[0]?.imageUrl : undefined;
      if (u?.startsWith("https://")) out = u;
    }
  } catch { /* icons are optional */ }
  if (out) iconCache.set(k, out);
  return out;
}
