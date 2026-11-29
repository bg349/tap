import { connection } from "next/server";
import { fetchSteamXml } from "@/lib/providers/steam/api";
import { youtube } from "@/lib/providers/youtube";
export async function GET() {
  await connection();
  const out: Record<string, unknown> = {};
  for (const v of ["robertsspaceindustries", "gabelogannewell", "76561197960287930"]) {
    try { const r = await fetchSteamXml(v); out[`steam:${v}`] = r && { p: { ...r.player }, games: r.games?.slice(0, 2), summary: r.summary.slice(0, 60) }; } catch (e) { out[`steam:${v}`] = String(e); }
  }
  try { const r = await youtube.fetchAccount("@google"); out.yt = r.ok ? { id: r.identity, desc: r.data.channel.description.slice(0, 120), vids: r.data.videos.slice(0, 2), n: r.data.videos.length } : r; } catch (e) { out.yt = String(e); }
  try { out.ytEvents = (await youtube.fetchEvents("@google", { recent: [] })).slice(0, 1); } catch (e) { out.ytEvents = String(e); }
  return Response.json(out);
}
