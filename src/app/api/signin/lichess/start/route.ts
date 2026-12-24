import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { backTo, oneTapEnabled, pkcePair, setSession, siteBase } from "@/lib/verification/signin";

/** Sends the signed-in user to Lichess's own approval page (OAuth with PKCE; Lichess needs no registration for this). */
export async function GET() {
  const base = await siteBase();
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!oneTapEnabled()) return NextResponse.redirect(backTo(base, "lichess", "failed"));
  const { verifier, challenge } = await pkcePair();
  const state = crypto.randomUUID();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: new URL(base).host,
    redirect_uri: `${base}/api/signin/lichess/callback`,
    code_challenge_method: "S256",
    code_challenge: challenge,
    state,
  });
  const res = NextResponse.redirect(`https://lichess.org/oauth?${params}`);
  await setSession(res, { source: "lichess", state, verifier });
  return res;
}
