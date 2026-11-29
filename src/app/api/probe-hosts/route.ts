import { connection } from "next/server";
const T: Record<string, string> = {
  steamXml: "https://steamcommunity.com/id/gabelogannewell/?xml=1",
  steamGamesXml: "https://steamcommunity.com/id/gabelogannewell/games?tab=all&xml=1",
  steamProfile: "https://steamcommunity.com/id/gabelogannewell",
  ytRss: "https://www.youtube.com/feeds/videos.xml?channel_id=UC_x5XG1OV2P6uZZ5FSM9Ttw",
  ytHandle: "https://www.youtube.com/@Google",
  ytOembed: "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ&format=json",
  ytApi: "https://www.googleapis.com/youtube/v3/channels?part=snippet&forHandle=@Google",
  twitchPage: "https://www.twitch.tv/directory",
  spotifyOembed: "https://open.spotify.com/oembed?url=https://open.spotify.com/user/spotify",
  spotifyUser: "https://open.spotify.com/user/spotify",
  discord: "https://discord.com/api/v10/users/80351110224678912",
  tiktok: "https://www.tiktok.com/@tiktok",
  instagram: "https://www.instagram.com/instagram/",
  traktApi: "https://api.trakt.tv/users/sean",
  kick: "https://kick.com/api/v2/channels/xqc",
};
export async function GET() {
  await connection();
  const out: Record<string, string> = {};
  await Promise.all(Object.entries(T).map(async ([k, u]) => {
    try {
      const r = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(9000), headers: { "User-Agent": "Mozilla/5.0 (compatible; TapApp/1.0)", Accept: "*/*" } });
      const t = await r.text();
      out[k] = `${r.status} len=${t.length} ${t.slice(0, 70).replace(/\s+/g, " ")} | steamy=${/steamID|personaname|onlineState/i.test(t)} desc=${/"description"|<description|shortDescription/i.test(t)}`;
    } catch (e) { out[k] = "ERR " + String(e).slice(0, 60); }
  }));
  return Response.json(out);
}
