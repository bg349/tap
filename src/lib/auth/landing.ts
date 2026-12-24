import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { REF_COOKIE } from "@/lib/social/discovery";
import { NEXT_COOKIE, safeNext } from "./next";

const HANDLE = /^[a-z0-9_]{3,24}$/;

/**
 * Where to send someone who has just signed in (password, email link or Google/Apple).
 * Unfinished profiles go to onboarding with their destination kept for afterwards. Otherwise: the page
 * they were headed to, else a friend's profile if they came from an invite link, else the fallback.
 */
export async function landingAfterAuth(supabase: SupabaseClient, userId: string, explicit?: string | null, fallback = "/"): Promise<string> {
  const jar = await cookies();
  const next = safeNext(explicit && explicit !== "/" ? explicit : null) ?? safeNext(jar.get(NEXT_COOKIE)?.value);
  const { data, error } = await supabase.from("profiles").select("onboarded").eq("id", userId).maybeSingle();
  if (!error && !data?.onboarded) return "/onboarding";
  if (next) {
    jar.delete(NEXT_COOKIE);
    return next;
  }
  const ref = decodeURIComponent(jar.get(REF_COOKIE)?.value ?? "").toLowerCase();
  if (HANDLE.test(ref)) {
    jar.delete(REF_COOKIE);
    return `/u/${ref}`;
  }
  return fallback;
}

/** The remembered destination, to hand to the email-confirmation link. */
export async function pendingNext(): Promise<string | null> {
  return safeNext((await cookies()).get(NEXT_COOKIE)?.value);
}
