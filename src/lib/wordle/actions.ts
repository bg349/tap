"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/auth/actions";
import { ensureProfile } from "@/lib/supabase/profile";
import { createClient, getUser } from "@/lib/supabase/server";
import { postWordle } from "./post";

/** One tap: adds Wordle to the signed-in user's linked apps (no account name needed). */
export async function linkWordle(): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  await ensureProfile(supabase, user);
  const { data: p } = await supabase.from("profiles").select("handle").eq("id", user.id).maybeSingle();
  const name = (p?.handle as string | undefined) ?? user.id.slice(0, 8);
  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !anon) return { error: "Linking isn't switched on yet. Check back soon." };
  const db = createPlainClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: result, error } = await db.rpc("link_with_secret", { p_secret: secret, p_user: user.id, p_source: "wordle", p_account: name, p_token: "none" });
  if (error || result !== "ok") return { error: "Couldn't add Wordle. Try again." };
  revalidatePath("/account");
  return { notice: "Wordle added. Paste your first result." };
}

/** Posts a pasted Wordle result to the feed. */
export async function shareWordle(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login");
  const res = await postWordle(await createClient(), user.id, String(form.get("text") ?? ""));
  if (!res.ok) return { error: res.error };
  revalidatePath("/account");
  revalidatePath("/");
  return { notice: res.notice };
}
