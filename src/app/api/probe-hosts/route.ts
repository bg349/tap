import { connection } from "next/server";
export async function GET() {
  await connection();
  const out: Record<string, unknown> = {};
  try {
    const res = await fetch("https://www.youtube.com/@google", { headers: { "User-Agent": "Mozilla/5.0 (compatible; TapApp/1.0; +https://github.com/bg349/tap)", "Accept-Language": "en-US,en;q=0.9", Cookie: "CONSENT=YES+1" }, cache: "no-store" });
    const t = await res.text();
    const i = t.indexOf("</head>");
    out.yt = { status: res.status, len: t.length, headEnd: i, canon: t.match(/<link[^>]+canonical[^>]*>/i)?.[0], ogt: t.match(/<meta[^>]+og:title[^>]*>/i)?.[0], ogd: t.match(/<meta[^>]+og:description[^>]*>/i)?.[0]?.slice(0, 200), ext: t.match(/"externalId":"[^"]+"/)?.[0], head: t.slice(0, 300), consent: /consent/i.test(t.slice(0, 5000)) };
  } catch (e) { out.yt = String(e); }
  const tags = (xml: string, n: string) => xml.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`))?.[1];
  for (const v of ["robin", "dgl", "chris", "alex", "freddy", "sam", "mike", "kevin"]) {
    try {
      const x = await (await fetch(`https://steamcommunity.com/id/${v}/?xml=1`, { cache: "no-store" })).text();
      if (/<privacyState>public/.test(x)) { out.steam = { v, xml: x.slice(0, 2500) }; break; }
      out[`s:${v}`] = tags(x, "privacyState") ?? x.slice(0, 80);
    } catch (e) { out[`s:${v}`] = String(e); }
  }
  return Response.json(out);
}
