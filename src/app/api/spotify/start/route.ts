import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/providers/xbox/msauth";
import { authorizeUrl, spotifyConfigured, SPOTIFY_STATE_COOKIE } from "@/lib/providers/spotify/api";

/** Sends the signed-in user to Spotify's own approval page. */
export async function GET() {
  const base = await siteOrigin();
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!spotifyConfigured()) return NextResponse.redirect(`${base}/account?spotify=failed`);
  const state = crypto.randomUUID();
  const res = NextResponse.redirect(authorizeUrl(base, state));
  res.cookies.set(SPOTIFY_STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/spotify" });
  return res;
}
