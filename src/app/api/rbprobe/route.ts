import { connection } from "next/server";
export async function GET() {
  await connection();
  const t = async (name: string, url: string, init?: RequestInit) => {
    try { const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000), ...init, headers: { "User-Agent": "Tap/0.1", Accept: "application/json", ...(init?.headers ?? {}) } }); return [name, r.status, (await r.text()).slice(0, 120)]; }
    catch (e) { return [name, "err", String(e)]; }
  };
  const out = await Promise.all([
    t("usernames", "https://users.roblox.com/v1/usernames/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usernames: ["roblox"] }) }),
    t("user", "https://users.roblox.com/v1/users/1"),
    t("badges", "https://badges.roblox.com/v1/users/1/badges?limit=3&sortOrder=Desc"),
    t("dates", "https://badges.roblox.com/v1/users/1/badges/awarded-dates?badgeIds=1"),
    t("badgesAuth", "https://badges.roblox.com/v1/users/1/badges?limit=3&sortOrder=Desc", { headers: { Cookie: `.ROBLOSECURITY=${process.env.ROBLOX_SECURITY_COOKIE ?? ""}` } }),
    t("datesAuth", "https://badges.roblox.com/v1/users/1/badges/awarded-dates?badgeIds=1", { headers: { Cookie: `.ROBLOSECURITY=${process.env.ROBLOX_SECURITY_COOKIE ?? ""}` } }),
    t("friends", "https://friends.roblox.com/v1/users/1/friends/count"),
    t("thumb", "https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=1&size=150x150&format=Png"),
    t("presence", "https://presence.roblox.com/v1/presence/users", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `.ROBLOSECURITY=${process.env.ROBLOX_SECURITY_COOKIE ?? ""}` }, body: JSON.stringify({ userIds: [1] }) }),
  ]);
  return Response.json({ cookieSet: !!process.env.ROBLOX_SECURITY_COOKIE, out });
}
