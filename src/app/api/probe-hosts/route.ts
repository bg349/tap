import { connection } from "next/server";
const T: Record<string, string> = {
  bsky: "https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=bsky.app",
  bskyFeed: "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=bsky.app&limit=3",
  hn: "https://hacker-news.firebaseio.com/v0/user/pg.json",
  hnAlgolia: "https://hn.algolia.com/api/v1/users/pg",
  mastodon: "https://mastodon.social/api/v1/accounts/lookup?acct=Gargron",
  codeforces: "https://codeforces.com/api/user.info?handles=tourist",
  cfStatus: "https://codeforces.com/api/user.status?handle=tourist&from=1&count=3",
  kitsu: "https://kitsu.io/api/edge/users?filter[name]=josh",
  leetcode: "https://alfa-leetcode-api.onrender.com/tourist",
  wikipedia: "https://en.wikipedia.org/w/api.php?action=query&list=users&ususers=Jimbo_Wales&usprop=editcount|registration&format=json",
  wpContribs: "https://en.wikipedia.org/w/api.php?action=query&list=usercontribs&ucuser=Jimbo_Wales&uclimit=3&format=json",
  github: "https://api.github.com/users/torvalds",
  mal: "https://api.jikan.moe/v4/users/Xinil",
};
export async function GET() {
  await connection();
  const out: Record<string, string> = {};
  await Promise.all(Object.entries(T).map(async ([k, u]) => {
    try {
      const r = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "TapApp/1.0", Accept: "application/json" } });
      out[k] = `${r.status} ${(await r.text()).slice(0, 80).replace(/\s+/g, " ")}`;
    } catch (e) { out[k] = "ERR " + String(e).slice(0, 60); }
  }));
  return Response.json(out);
}
