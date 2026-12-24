import "server-only";
import { upstreamFetch } from "@/lib/providers/polite";

const API = "https://api.steampowered.com";
const key = () => process.env.STEAM_API_KEY ?? "";

export class SteamConfigError extends Error {}

/** Steam's public community pages need no key. STEAM_COMMUNITY_BASE can point at a mock for testing. */
const COMMUNITY = process.env.STEAM_COMMUNITY_BASE ?? "https://steamcommunity.com";

const xmlDecode = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? xmlDecode(m[1]) : undefined;
};

export interface SteamXmlProfile { player: SteamPlayer; games: SteamGame[] | null; summary: string }

/** Public profile via the community XML. `idOrVanity` is a 17-digit id or a vanity name. null = no such profile. */
export async function fetchSteamXml(idOrVanity: string): Promise<SteamXmlProfile | null> {
  const path = /^7656\d{13}$/.test(idOrVanity) ? `profiles/${idOrVanity}` : `id/${encodeURIComponent(idOrVanity)}`;
  const res = await upstreamFetch("steam", `${COMMUNITY}/${path}/?xml=1`, { headers: { "User-Agent": "Tap/0.1 (https://github.com/bg349/tap)" }, cache: "no-store", signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`Steam returned ${res.status}`);
  const xml = await res.text();
  if (/<error>/.test(xml) || !xml.includes("<profile>")) return null;
  const steamid = tag(xml, "steamID64");
  if (!steamid) return null;
  const isPublic = tag(xml, "privacyState") === "public";
  const inGame = xml.match(/<inGameInfo>([\s\S]*?)<\/inGameInfo>/)?.[1];
  const gameLink = inGame ? tag(inGame, "gameLink") : undefined;
  const since = tag(xml, "memberSince");
  const created = since ? Date.parse(`${since} UTC`) : NaN;
  const games: SteamGame[] = [];
  if (isPublic) {
    for (const g of xml.match(/<mostPlayedGame>[\s\S]*?<\/mostPlayedGame>/g) ?? []) {
      const name = tag(g, "gameName");
      const appid = Number(tag(g, "gameLink")?.match(/\/app\/(\d+)/)?.[1]);
      if (!name || !appid) continue;
      const recent = parseFloat(tag(g, "hoursPlayed") ?? "0") || 0;
      const total = parseFloat((tag(g, "hoursOnRecord") ?? "0").replace(/,/g, "")) || 0;
      games.push({ appid, name, playtime_2weeks: Math.round(recent * 60), playtime_forever: Math.round(total * 60), icon_url: tag(g, "gameIcon") });
    }
  }
  return {
    summary: tag(xml, "summary") ?? "",
    games: isPublic ? games : null,
    player: {
      steamid,
      personaname: tag(xml, "steamID") ?? steamid,
      profileurl: `https://steamcommunity.com/profiles/${steamid}`,
      avatarfull: tag(xml, "avatarFull"),
      communityvisibilitystate: isPublic ? 3 : 1,
      gameextrainfo: inGame ? tag(inGame, "gameName") : undefined,
      gameid: gameLink?.match(/\/app\/(\d+)/)?.[1],
      timecreated: Number.isFinite(created) ? Math.floor(created / 1000) : undefined,
    },
  };
}

export interface SteamGame {
  appid: number;
  name: string;
  playtime_2weeks?: number;
  playtime_forever: number;
  img_icon_url?: string;
  /** Full icon URL, when it comes from the keyless community page. */
  icon_url?: string;
}

export interface SteamPlayer {
  steamid: string;
  personaname: string;
  profileurl: string;
  avatarfull?: string;
  /** 3 = public. Anything else hides game data. */
  communityvisibilitystate: number;
  gameextrainfo?: string;
  gameid?: string;
  timecreated?: number;
  loccountrycode?: string;
}

export interface SteamData {
  player: SteamPlayer;
  /** null when the profile's game details are private. */
  games: SteamGame[] | null;
}

async function call<T>(path: string, params: Record<string, string>): Promise<T> {
  if (!key()) throw new SteamConfigError("Steam isn't set up yet.");
  const res = await upstreamFetch("steam", `${API}/${path}?${new URLSearchParams({ key: key(), ...params })}`, {
    next: { revalidate: 120 },
  });
  if (!res.ok) throw new Error(`Steam returned ${res.status}`);
  return (await res.json()) as T;
}

/** Accepts a profile URL, a 17-digit SteamID, or a vanity name; returns a SteamID64 or null. */
export async function resolveSteamId(input: string): Promise<string | null> {
  const raw = input.trim();
  const direct = raw.match(/(?:profiles\/)?\b(7656\d{13})\b/)?.[1];
  if (direct) return direct;
  const vanity = (raw.match(/steamcommunity\.com\/id\/([^/?#]+)/i)?.[1] ?? raw).replace(/^@/, "");
  if (!/^[A-Za-z0-9_-]{2,32}$/.test(vanity)) return null;
  if (!key()) return (await fetchSteamXml(vanity))?.player.steamid ?? null;
  const { response } = await call<{ response: { success: number; steamid?: string } }>(
    "ISteamUser/ResolveVanityURL/v1/",
    { vanityurl: vanity },
  );
  return response.success === 1 ? (response.steamid ?? null) : null;
}

export async function fetchPlayer(steamId: string): Promise<SteamPlayer | null> {
  if (!key()) return (await fetchSteamXml(steamId))?.player ?? null;
  const { response } = await call<{ response: { players: SteamPlayer[] } }>(
    "ISteamUser/GetPlayerSummaries/v2/",
    { steamids: steamId },
  );
  return response.players[0] ?? null;
}

/** Player and recent games together, using a single request when there is no API key. */
export async function fetchSteamSnapshot(steamId: string): Promise<{ player: SteamPlayer | null; games: SteamGame[] | null }> {
  if (!key()) {
    const x = await fetchSteamXml(steamId);
    return { player: x?.player ?? null, games: x?.games ?? null };
  }
  const player = await fetchPlayer(steamId);
  return { player, games: player && player.communityvisibilitystate === 3 ? await fetchRecentGames(steamId) : null };
}

export async function fetchRecentGames(steamId: string): Promise<SteamGame[] | null> {
  if (!key()) return (await fetchSteamXml(steamId))?.games ?? null;
  const { response } = await call<{ response: { games?: SteamGame[] } }>(
    "IPlayerService/GetRecentlyPlayedGames/v1/",
    { steamid: steamId, count: "5" },
  );
  // Absent `games` means private game details (or nothing played); an empty list means public + idle.
  return response.games ?? null;
}

export const gameIcon = (g: SteamGame) =>
  g.icon_url ? g.icon_url : g.img_icon_url ? `https://media.steampowered.com/steamcommunity/public/images/apps/${g.appid}/${g.img_icon_url}.jpg` : null;

export function hours(min: number) {
  const h = min / 60;
  return `${h < 10 ? h.toFixed(1).replace(/\.0$/, "") : Math.round(h)} hr${h === 1 ? "" : "s"}`;
}
