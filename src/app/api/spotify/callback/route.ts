import { createClient as createPlainClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/providers/xbox/msauth";
import { exchangeCode, spotifyConfigured, SPOTIFY_STATE_COOKIE } from "@/lib/providers/spotify/api";

/** Spotify sends the user back here; approving proves the account is theirs. */
export async function GET(req: NextRequest) {
  const base = await siteOrigin();
  const back = (r: string) => {
    const res = NextResponse.redirect(`${base}/account?spotify=${r}`);
    res.cookies.delete({ name: SPOTIFY_STATE_COOKIE, path: "/api/spotify" });
    return res;
  };
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!spotifyConfigured()) return back("failed");
  const q = req.nextUrl.searchParams;
  const state = q.get("state");
  if (!state || state !== req.cookies.get(SPOTIFY_STATE_COOKIE)?.value) return back("state");
  const code = q.get("code");
  if (!code) return back("failed");

  let who: Awaited<ReturnType<typeof exchangeCode>>;
  try { who = await exchangeCode(code, base); } catch { return back("failed"); }

  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !key) return back("failed");
  const db = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("link_with_secret", { p_secret: secret, p_user: user.id, p_source: "spotify", p_account: who.name, p_token: who.refreshToken });
  if (error) return back("failed");
  return back(data === "taken" ? "taken" : data === "ok" ? "ok" : "failed");
}
