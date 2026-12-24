import "server-only";
import { createClient as createPlainClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Xbox verification is switched off: a typed gamertag is the owner's from then on (the first Tap account to claim it keeps it).
 * Finishes a link that start_verification just opened, or one left half-finished from before the switch-off.
 */
export async function finishXboxLink(supabase: SupabaseClient, userId: string, account: string, code: string): Promise<"ok" | "taken" | "error"> {
  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !key) return "error";
  const db = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("finish_verification", { p_secret: secret, p_user: userId, p_source: "xbox", p_account: account, p_code: code });
  if (error) return "error";
  if (data === "taken") return "taken";
  if (data !== "ok") return "error";
  await supabase.from("connections").update({ audience: "friends" }).eq("user_id", userId).eq("source", "xbox").eq("audience", "only-me");
  return "ok";
}

/** A gamertag typed before verification was switched off is still waiting for a code. Link it now; true if it worked. */
export async function healLegacyXbox(supabase: SupabaseClient, userId: string, account: string): Promise<boolean> {
  const { data: code } = await supabase.rpc("start_verification", { p_source: "xbox", p_account: account });
  if (typeof code !== "string" || !code) return false;
  return (await finishXboxLink(supabase, userId, account, code)) === "ok";
}
