import "server-only";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { origin } from "./steam-openid";
import type { OneTapSource } from "./config";

/**
 * "Sign in with <app>" proof of ownership (OAuth with PKCE). The app itself vouches for who the person is, so no code is
 * pasted anywhere. Tap asks for the least access there is (identity only), reads the username once, and throws the
 * access token away (it is never saved, and it is revoked at the service where the service allows it).
 * Needs no new database code: it uses the same one-time start/finish pair as the code step.
 */
export const SIGNIN_COOKIE = "tap_signin";
export const COOKIE_PATH = "/api/signin";

/** Kill switch: ONE_TAP=0 hides the sign-in buttons and refuses the routes. Everything already linked stays. */
export const oneTapEnabled = () => process.env.ONE_TAP !== "0";

export const siteBase = origin;

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

export async function pkcePair() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  return { verifier, challenge };
}

/** What we remember between sending the person away and their return. Held in their own browser for ten minutes. */
export interface SignInSession {
  source: OneTapSource;
  state: string;
  verifier: string;
  /** Mastodon only: the server and the one-off app it made for this sign-in. */
  host?: string;
  clientId?: string;
  clientSecret?: string;
}

export async function setSession(res: { cookies: { set: (name: string, value: string, o: object) => unknown } }, s: SignInSession) {
  res.cookies.set(SIGNIN_COOKIE, Buffer.from(JSON.stringify(s)).toString("base64url"), { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: COOKIE_PATH });
}

export async function readSession(source: OneTapSource, state: string | null): Promise<SignInSession | null> {
  const raw = (await cookies()).get(SIGNIN_COOKIE)?.value;
  if (!raw || !state) return null;
  try {
    const s = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as SignInSession;
    return s.source === source && s.state === state && typeof s.verifier === "string" ? s : null;
  } catch {
    return null;
  }
}

export type SignInResult = "ok" | "taken" | "failed";

/**
 * Record that `account` on `source` is proven to belong to this Tap user. Same path as pasting a code: issue a one-time code,
 * then finish with it. A claim someone else only typed in (never proved) is displaced by this, exactly as for a code.
 */
export async function finishSignIn(userId: string, source: OneTapSource, account: string): Promise<SignInResult> {
  const supabase = await createClient();
  const { data: oneTime, error: startErr } = await supabase.rpc("start_verification", { p_source: source, p_account: account });
  if (startErr) return "failed";
  if (!oneTime) return "ok"; // already verified for this account
  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !key) return "failed";
  const db = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("finish_verification", { p_secret: secret, p_user: userId, p_source: source, p_account: account, p_code: oneTime });
  if (error) return "failed";
  if (data === "ok") await supabase.from("connections").update({ audience: "friends" }).eq("user_id", userId).eq("source", source).eq("audience", "only-me");
  return data === "taken" ? "taken" : data === "ok" ? "ok" : "failed";
}

/** Where every sign-in sends the person back to: the account page, with the outcome in the address. */
export const backTo = (base: string, source: OneTapSource, result: SignInResult | "state") => {
  const res = `${base}/account?signin=${source}:${result}`;
  return res;
};
