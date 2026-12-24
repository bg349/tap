import "server-only";

/**
 * Xbox via OpenXBL (https://xbl.io), which has a free tier with no approval:
 * sign in with Microsoft at xbl.io, copy the key, set XBL_API_KEY. Without the
 * key the Xbox card stays hidden and nothing here is called.
 * XBL_API_BASE can point at a mock for local testing.
 */
const BASE = process.env.XBL_API_BASE ?? "https://xbl.io/api/v2";

export class XboxConfigError extends Error {}
export class XboxNotFoundError extends Error {}
/** OpenXBL's free tier allows 60 requests per 5 minutes; over that it answers {code: 429}. */
export class XboxRateLimitError extends Error {}

const cache = new Map<string, { at: number; val: unknown }>();
async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, keepNull = false): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.val as T;
  const val = await load();
  if (keepNull || (val !== null && val !== undefined)) cache.set(key, { at: Date.now(), val });
  return val;
}

export interface XboxTitle {
  name: string;
  titleId: string;
  image: string | null;
  lastPlayed: string | null;
  /** Achievements unlocked out of the total, only when Xbox reported both as sensible numbers. */
  achievements?: { done: number; total: number };
}

export interface XboxData {
  xuid: string;
  gamertag: string;
  avatar: string | null;
  gamerscore: number | null;
  /** What they are playing right now, if online. */
  nowPlaying: string | null;
  recent: XboxTitle[];
}

/** Xbox is live: it needs XBL_API_KEY. Set XBOX_SHELVED = true to hide the card again. */
export const XBOX_SHELVED = false;
export const xboxEnabled = () => !XBOX_SHELVED && Boolean(process.env.XBL_API_KEY);

/** After OpenXBL says "rate limit", stop calling for a bit (per server instance) so retries and the background sync don't keep refilling its 5-minute window. */
let blockedUntil = 0;

async function call<T>(path: string, init?: { body: unknown }): Promise<T | null> {
  const key = process.env.XBL_API_KEY;
  if (!key) throw new XboxConfigError("Xbox isn't set up yet.");
  if (Date.now() < blockedUntil) throw new XboxRateLimitError("OpenXBL rate limit (cooling down)");
  const res = await fetch(`${BASE}${path}`, {
    ...(init ? { method: "POST", body: JSON.stringify(init.body) } : {}),
    headers: { "X-Authorization": key, Accept: "application/json", "Accept-Language": "en-US", ...(init ? { "Content-Type": "application/json" } : {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) {
    console.error(`[xbox] OpenXBL ${path.replace(/\/\d{6,}/g, "/:xuid")} returned 404 ${(await res.text().catch(() => "")).slice(0, 200)}`);
    return null;
  }
  if (res.status === 429) blockedUntil = Date.now() + 90_000;
  if (res.status === 429) throw new XboxRateLimitError("OpenXBL rate limit");
  if (!res.ok) {
    console.error(`[xbox] OpenXBL ${path.replace(/\/\d{6,}/g, "/:xuid")} returned ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
    throw new Error(`OpenXBL returned ${res.status}`);
  }
  const text = await res.text();
  try {
    const parsed = JSON.parse(text) as { code?: number } | null;
    if (parsed && !Array.isArray(parsed) && parsed.code === 429) {
      blockedUntil = Date.now() + 90_000;
      console.error(`[xbox] OpenXBL rate limit hit: ${text.slice(0, 200)}`);
      throw new XboxRateLimitError("OpenXBL rate limit");
    }
    // OpenXBL wraps most replies as {"content": ...}; unwrap so callers see the real payload.
    if (parsed && !Array.isArray(parsed) && "content" in parsed) return (parsed as { content: T }).content;
    return parsed as T;
  } catch (e) {
    if (e instanceof XboxRateLimitError) throw e;
    console.error(`[xbox] OpenXBL ${path.replace(/\/\d{6,}/g, "/:xuid")} returned non-JSON ${res.status} ${text.slice(0, 200)}`);
    throw new Error("OpenXBL returned non-JSON");
  }
}

interface Setting { id: string; value: string }
interface ProfileUser { id: string; settings?: Setting[] }
const setting = (u: ProfileUser, id: string) => u.settings?.find((s) => s.id === id)?.value ?? null;

/** Looks up a gamertag; returns its xuid and public profile text, or null if there is no such gamertag. Throws on real errors (rate limit, bad key, outage) so they are not reported as "doesn't exist". */
export function lookupGamertag(gamertag: string, fresh = false) {
  // A gamertag's xuid and avatar barely change, so background syncs reuse them for 6 hours to save OpenXBL's 60-per-5-minutes budget; verification asks for fresh data.
  if (fresh) return lookupUncached(gamertag);
  return cached(`gt:${gamertag.trim().toLowerCase()}`, 6 * 3600_000, () => lookupUncached(gamertag));
}

async function lookupUncached(gamertag: string) {
  const gt = gamertag.trim();
  // OpenXBL's documented exact lookup is /friends/search?gt=; the older /search/ route is only a fallback.
  const exact = await call<{ profileUsers?: ProfileUser[]; people?: { xuid: string; gamertag: string }[] }>(
    `/friends/search?gt=${encodeURIComponent(gt)}`,
  );
  let user: ProfileUser | undefined = exact?.profileUsers?.[0];
  let xuid = user?.id ?? exact?.people?.find((p) => p.gamertag.toLowerCase() === gt.toLowerCase())?.xuid;
  if (!xuid) {
    const found = await call<{ people?: { xuid: string; gamertag: string }[]; profileUsers?: ProfileUser[] }>(
      `/search/${encodeURIComponent(gt)}`,
    );
    xuid = found?.people?.find((p) => p.gamertag.toLowerCase() === gt.toLowerCase())?.xuid ?? found?.profileUsers?.[0]?.id;
    user = found?.profileUsers?.[0];
  }
  if (!xuid) {
    console.error(`[xbox] no xuid for "${gt}"; exact reply: ${JSON.stringify(exact)?.slice(0, 300)}`);
    return null;
  }
  if (!user?.settings?.length) {
    const acct = await call<{ profileUsers?: ProfileUser[] }>(`/account/${xuid}`).catch(() => null);
    user = acct?.profileUsers?.[0] ?? user;
  }
  return {
    xuid,
    gamertag: (user && setting(user, "Gamertag")) ?? gt,
    bio: (user && setting(user, "Bio")) ?? "",
    /** Every editable free-text field (Bio, Location, Real name...), so the code can go in whichever one the user can reach. */
    proofText: user
      ? ["Bio", "Location", "RealName", "RealNameOverride", "FirstName", "LastName"].map((id) => setting(user!, id) ?? "").join(" ")
      : "",
    avatar: (user && setting(user, "GameDisplayPicRaw")) ?? null,
    gamerscore: user ? Number(setting(user, "Gamerscore")) || null : null,
  };
}

export function fetchNowPlaying(xuid: string): Promise<string | null> {
  return cached(`np:${xuid}`, 3 * 60_000, () => nowPlayingUncached(xuid), true);
}

async function nowPlayingUncached(xuid: string): Promise<string | null> {
  // A rate limit must not look like "not playing" (and must not be cached as that): let it through so callers can say "unknown".
  const body = await call<unknown>(`/${xuid}/presence`).catch((e) => { if (e instanceof XboxRateLimitError) throw e; return null; });
  const first = (Array.isArray(body) ? body[0] : body) as
    | { state?: string; devices?: { titles?: { name?: string; placement?: string; state?: string }[] }[] }
    | null;
  if (!first || first.state !== "Online") return null;
  for (const d of first.devices ?? []) {
    for (const t of d.titles ?? []) {
      if (t.name && t.placement !== "Background" && t.name.toLowerCase() !== "home") return t.name;
    }
  }
  return null;
}

/** Done/total achievements, or undefined unless both are whole numbers with 0 <= done <= total and total > 0. */
export function achievementCount(a: { currentAchievements?: unknown; totalAchievements?: unknown } | undefined): { done: number; total: number } | undefined {
  const done = a?.currentAchievements, total = a?.totalAchievements;
  return typeof done === "number" && typeof total === "number" && Number.isInteger(done) && Number.isInteger(total) && total > 0 && done >= 0 && done <= total ? { done, total } : undefined;
}

export function fetchRecentTitles(xuid: string): Promise<XboxTitle[]> {
  return cached(`rt:${xuid}`, 30 * 60_000, () => recentTitlesUncached(xuid));
}

async function recentTitlesUncached(xuid: string): Promise<XboxTitle[]> {
  const body = await call<{
    titles?: { name: string; titleId: string; displayImage?: string; titleHistory?: { lastTimePlayed?: string }; achievement?: { currentAchievements?: unknown; totalAchievements?: unknown } }[];
  }>(`/achievements/player/${xuid}`);
  return (body?.titles ?? [])
    .filter((t) => t.name)
    .map((t) => ({
      name: t.name,
      titleId: String(t.titleId),
      image: t.displayImage ?? null,
      lastPlayed: t.titleHistory?.lastTimePlayed ?? null,
      achievements: achievementCount(t.achievement),
    }))
    .slice(0, 6);
}

/** The gamertag of Tap's own Xbox account (owner of the OpenXBL key): users message their code to it. Fixed, so no API call (and no rate limit) per page view. */
export async function ownerGamertag(): Promise<string | null> {
  if (!xboxEnabled()) return null;
  return process.env.XBOX_TAP_GAMERTAG || "TapAppXbox";
}

/** Text of the conversation between the key owner and this xuid (what they sent to Tap's account). */
export async function conversationText(xuid: string): Promise<string> {
  const one = await call<unknown>(`/conversations/${xuid}`).catch(() => null);
  const all = one ? null : await call<unknown>("/conversations").catch(() => null);
  return JSON.stringify(one ?? all ?? "");
}

/** Sends a message from Tap's Xbox account (OpenXBL POST /conversations). True only if OpenXBL accepted it; Xbox privacy settings can still keep it from non-friends, so callers keep a fallback. */
export async function sendMessage(xuid: string, message: string): Promise<"sent" | "limited" | "failed"> {
  try {
    blockedUntil = 0; // sending is the user's explicit request, so it goes ahead even during the background cooldown
    const out = await call<unknown>("/conversations", { body: { xuid, message } });
    console.error(`[xbox] send message reply: ${JSON.stringify(out)?.slice(0, 300)}`);
    return out !== null ? "sent" : "failed";
  } catch (e) {
    console.error(`[xbox] send message failed: ${e instanceof Error ? e.message : e}`);
    return e instanceof XboxRateLimitError ? "limited" : "failed";
  }
}
