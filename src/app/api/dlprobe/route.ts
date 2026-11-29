import { NextResponse } from "next/server";

// TEMPORARY diagnostic: shows what Duolingo's public endpoints return from Vercel. Removed after use.
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get("u") ?? "luis";
  const uas: Record<string, string> = {
    tap: "Mozilla/5.0 (compatible; Tap/0.1; +https://github.com/bg349/tap)",
    browser: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  };
  const urls = [
    `https://www.duolingo.com/2017-06-30/users?username=${encodeURIComponent(u)}&fields=username,name,streak,totalXp`,
    `https://www.duolingo.com/2017-06-30/users?username=${encodeURIComponent(u)}`,
    `https://www.duolingo.com/profile/${encodeURIComponent(u)}`,
  ];
  const out: unknown[] = [];
  for (const url of urls) for (const [k, ua] of Object.entries(uas)) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": ua, Accept: "application/json,text/html" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      out.push({ url, ua: k, status: r.status, ct: r.headers.get("content-type"), body: (await r.text()).slice(0, 400) });
    } catch (e) { out.push({ url, ua: k, error: String(e) }); }
  }
  return NextResponse.json(out);
}
