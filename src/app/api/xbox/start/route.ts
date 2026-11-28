import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { authorizeUrl, msConfigured, siteOrigin, XBOX_STATE_COOKIE } from "@/lib/providers/xbox/msauth";

/** Sends the signed-in user to Microsoft's own sign-in page. */
export async function GET() {
  const base = await siteOrigin();
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!msConfigured()) return NextResponse.redirect(`${base}/account?xbox=failed`);
  const state = crypto.randomUUID();
  const res = NextResponse.redirect(authorizeUrl(base, state));
  res.cookies.set(XBOX_STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/xbox" });
  return res;
}
