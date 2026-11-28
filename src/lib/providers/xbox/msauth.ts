import "server-only";
import { headers } from "next/headers";

export const XBOX_STATE_COOKIE = "tap_xbox_state";
export const msConfigured = () => Boolean(process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET);

export async function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
}

const AUTH = "https://login.microsoftonline.com/consumers/oauth2/v2.0";

export function authorizeUrl(base: string, state: string) {
  const p = new URLSearchParams({
    client_id: process.env.MS_CLIENT_ID!,
    response_type: "code",
    redirect_uri: `${base}/api/xbox/callback`,
    scope: "XboxLive.signin",
    state,
    prompt: "select_account",
  });
  return `${AUTH}/authorize?${p}`;
}

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "x-xbl-contract-version": "1" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`xbox auth ${res.status}`);
  return res.json();
}

/** Trades the Microsoft sign-in code for the signer's real Xbox identity (xuid + gamertag). */
export async function xboxIdentity(code: string, base: string): Promise<{ xuid: string; gamertag: string }> {
  const tok = await fetch(`${AUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.MS_CLIENT_ID!,
      client_secret: process.env.MS_CLIENT_SECRET!,
      code,
      grant_type: "authorization_code",
      redirect_uri: `${base}/api/xbox/callback`,
      scope: "XboxLive.signin",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!tok.ok) throw new Error(`ms token ${tok.status}`);
  const { access_token } = (await tok.json()) as { access_token: string };
  const user = await postJson("https://user.auth.xboxlive.com/user/authenticate", {
    Properties: { AuthMethod: "RPS", SiteName: "user.auth.xboxlive.com", RpsTicket: `d=${access_token}` },
    RelyingParty: "http://auth.xboxlive.com",
    TokenType: "JWT",
  });
  const xsts = await postJson("https://xsts.auth.xboxlive.com/xsts/authorize", {
    Properties: { UserTokens: [user.Token], SandboxId: "RETAIL" },
    RelyingParty: "http://xboxlive.com",
    TokenType: "JWT",
  });
  const xui = xsts?.DisplayClaims?.xui?.[0];
  if (!xui?.xid || !xui?.gtg) throw new Error("no xbox identity");
  return { xuid: String(xui.xid), gamertag: String(xui.gtg) };
}
