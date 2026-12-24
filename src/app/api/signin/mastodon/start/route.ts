import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { backTo, oneTapEnabled, pkcePair, setSession, siteBase } from "@/lib/verification/signin";
import { parseAcct } from "@/lib/providers/mastodon/api";

const UA = "Tap/1.0 (activity sharing app; +https://taplive.app)";
const SCOPE = "read:accounts";

/** The person types their server (or full address). We make a one-off app on that server, then send them to its approval page. */
export async function GET(req: NextRequest) {
  const base = await siteBase();
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!oneTapEnabled()) return NextResponse.redirect(backTo(base, "mastodon", "failed"));

  // "mastodon.social", "@alice@mastodon.social", "alice@mastodon.social" or a profile link all work.
  const typed = (req.nextUrl.searchParams.get("server") ?? "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  const host = (typed.includes("@") ? parseAcct(typed)?.host : parseAcct(`x@${typed}`)?.host) ?? null;
  if (!host) return NextResponse.redirect(`${base}/account?signin=mastodon:server`);

  const redirectUri = `${base}/api/signin/mastodon/callback`;
  let clientId: string | undefined;
  let clientSecret: string | undefined;
  try {
    const r = await fetch(`https://${host}/api/v1/apps`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": UA },
      body: JSON.stringify({ client_name: "Tap", redirect_uris: redirectUri, scopes: SCOPE, website: base }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return NextResponse.redirect(`${base}/account?signin=mastodon:server`);
    const j = (await r.json()) as { client_id?: string; client_secret?: string };
    clientId = j.client_id;
    clientSecret = j.client_secret;
  } catch {
    return NextResponse.redirect(`${base}/account?signin=mastodon:server`);
  }
  if (!clientId || !clientSecret) return NextResponse.redirect(`${base}/account?signin=mastodon:server`);

  const { verifier, challenge } = await pkcePair();
  const state = crypto.randomUUID();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: SCOPE,
    state,
    code_challenge_method: "S256",
    code_challenge: challenge,
  });
  const res = NextResponse.redirect(`https://${host}/oauth/authorize?${params}`);
  await setSession(res, { source: "mastodon", state, verifier, host, clientId, clientSecret });
  return res;
}
