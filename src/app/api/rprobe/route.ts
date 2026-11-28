import { connection } from "next/server";
export async function GET() {
  await connection();
  const probe = async (url: string, ua: string) => {
    try {
      const r = await fetch(url, { headers: { "User-Agent": ua, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      return { status: r.status, head: (await r.text()).slice(0, 100) };
    } catch (e) { return { error: String(e) }; }
  };
  const UA1 = "Tap/0.1 (profile aggregator)";
  const UA2 = "Mozilla/5.0 (compatible; TapBot/0.1; +https://tap-rouge-five.vercel.app)";
  return Response.json({
    www: await probe("https://www.reddit.com/user/spez/about.json", UA1),
    www_ua2: await probe("https://www.reddit.com/user/spez/about.json", UA2),
    old: await probe("https://old.reddit.com/user/spez/about.json", UA2),
    rss: await probe("https://www.reddit.com/user/spez/.rss", UA2),
    sub: await probe("https://www.reddit.com/user/spez/submitted.json?limit=2", UA2),
    comm: await probe("https://www.reddit.com/user/spez/comments.json?limit=2", UA2),
  });
}
