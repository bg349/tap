import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * A cookie-less Supabase client plus the shared CRON_SECRET, for the secret-gated
 * database functions (storing feed items, linking accounts). Only ever used on the
 * server, after the code has already checked who the signed-in user is.
 */
export function secretClient() {
  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !key) return null;
  return { secret, db: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) };
}
