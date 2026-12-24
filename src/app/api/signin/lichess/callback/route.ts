import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { backTo, COOKIE_PATH, finishSignIn, oneTapEnabled, readSession, SIGNIN_COOKIE, siteBase, type SignInResult } from "@/lib/verification/signin";

const UA = "Tap/1.0 (activity sharing app; +https://taplive.app)";

/** Lichess sends the person back here. We read their username once, link it as proven, and drop the access token. */
export async function GET(req: NextRequest) {
  const base = await siteBase();
  const back = (r: SignInResult | "state") => {
    const res = NextResponse.redirect(backTo(base, "lichess", r));
    res.cookies.delete({ name: SIGNIN_COOKIE, path: COOKIE_PATH });
    return res;
  };
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!oneTapEnabled()) return back("failed");

  const q = req.nextUrl.searchParams;
  const session = await readSession("lichess", q.get("state"));
  if (!session) return back("state");
  const code = q.get("code");
  if (!code) return back("failed");

  let token: string | undefined;
  let username: string | undefined;
  try {
    const t = await fetch("https://lichess.org/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "User-Agent": UA },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: session.verifier,
        redirect_uri: `${base}/api/signin/lichess/callback`,
        client_id: new URL(base).host,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!t.ok) return back("failed");
    token = ((await t.json()) as { access_token?: string }).access_token;
    if (!token) return back("failed");
    const a = await fetch("https://lichess.org/api/account", {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": UA },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!a.ok) return back("failed");
    username = ((await a.json()) as { username?: string }).username;
  } catch {
    return back("failed");
  } finally {
    // Tap never keeps the access token: hand it back to Lichess now that the username is read.
    if (token) {
      void fetch("https://lichess.org/api/token", { method: "DELETE", headers: { Authorization: `Bearer ${token}`, "User-Agent": UA }, signal: AbortSignal.timeout(5000) }).catch(() => {});
    }
  }
  if (!username || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,28}[A-Za-z0-9]$/.test(username)) return back("failed");
  return back(await finishSignIn(user.id, "lichess", username.toLowerCase()));
}
