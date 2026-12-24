import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { parseAcct } from "@/lib/providers/mastodon/api";
import { backTo, COOKIE_PATH, finishSignIn, oneTapEnabled, readSession, SIGNIN_COOKIE, siteBase, type SignInResult } from "@/lib/verification/signin";

const UA = "Tap/1.0 (activity sharing app; +https://taplive.app)";

/** The Mastodon server sends the person back here. We read who they are once, link it as proven, and revoke the access token. */
export async function GET(req: NextRequest) {
  const base = await siteBase();
  const back = (r: SignInResult | "state") => {
    const res = NextResponse.redirect(backTo(base, "mastodon", r));
    res.cookies.delete({ name: SIGNIN_COOKIE, path: COOKIE_PATH });
    return res;
  };
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!oneTapEnabled()) return back("failed");

  const q = req.nextUrl.searchParams;
  const session = await readSession("mastodon", q.get("state"));
  if (!session?.host || !session.clientId || !session.clientSecret || !parseAcct(`x@${session.host}`)) return back("state");
  const code = q.get("code");
  if (!code) return back("failed");
  const host = session.host;

  let token: string | undefined;
  let username: string | undefined;
  try {
    const t = await fetch(`https://${host}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": UA },
      body: JSON.stringify({
        grant_type: "authorization_code",
        code,
        client_id: session.clientId,
        client_secret: session.clientSecret,
        redirect_uri: `${base}/api/signin/mastodon/callback`,
        code_verifier: session.verifier,
        scope: "read:accounts",
      }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!t.ok) return back("failed");
    token = ((await t.json()) as { access_token?: string }).access_token;
    if (!token) return back("failed");
    const a = await fetch(`https://${host}/api/v1/accounts/verify_credentials`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": UA },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!a.ok) return back("failed");
    username = ((await a.json()) as { username?: string }).username;
  } catch {
    return back("failed");
  } finally {
    // Tap never keeps the access token: hand it back to the server now that the name is read.
    if (token) {
      void fetch(`https://${host}/oauth/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": UA },
        body: JSON.stringify({ client_id: session.clientId, client_secret: session.clientSecret, token }),
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      }).catch(() => {});
    }
  }
  const account = username ? `${username}@${host}`.toLowerCase() : "";
  if (!parseAcct(account)) return back("failed");
  return back(await finishSignIn(user.id, "mastodon", account));
}
