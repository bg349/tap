import { createClient as createPlainClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, getUser } from "@/lib/supabase/server";
import { msConfigured, siteOrigin, xboxIdentity, XBOX_STATE_COOKIE } from "@/lib/providers/xbox/msauth";

/** Microsoft sends the user back here; we read their real gamertag from Xbox and mark the link verified. */
export async function GET(req: NextRequest) {
  const base = await siteOrigin();
  const back = (r: string) => {
    const res = NextResponse.redirect(`${base}/account?xbox=${r}`);
    res.cookies.delete({ name: XBOX_STATE_COOKIE, path: "/api/xbox" });
    return res;
  };
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${base}/login`);
  if (!msConfigured()) return back("failed");

  const q = req.nextUrl.searchParams;
  const state = q.get("state");
  if (!state || state !== req.cookies.get(XBOX_STATE_COOKIE)?.value) return back("state");
  const code = q.get("code");
  if (!code) return back("failed");

  let gamertag: string;
  try {
    gamertag = (await xboxIdentity(code, base)).gamertag;
  } catch {
    return back("failed");
  }

  const supabase = await createClient();
  const { data: oneTime, error: startErr } = await supabase.rpc("start_verification", { p_source: "xbox", p_account: gamertag });
  if (startErr) return back("failed");
  if (!oneTime) return back("ok"); // already verified for this gamertag

  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !key) return back("failed");
  const db = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("finish_verification", {
    p_secret: secret, p_user: user.id, p_source: "xbox", p_account: gamertag, p_code: oneTime,
  });
  if (error) return back("failed");
  if (data === "ok") await supabase.from("connections").update({ audience: "friends" }).eq("user_id", user.id).eq("source", "xbox").eq("audience", "only-me");
  return back(data === "taken" ? "taken" : data === "ok" ? "ok" : "failed");
}
