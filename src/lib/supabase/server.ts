import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { connection } from "next/server";

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  }
  return { url, key };
}

/** A Supabase client bound to the current request's auth cookies. */
export async function createClient() {
  // Auth reads the clock; opt out of prerendering so it never runs at build time.
  await connection();
  const cookieStore = await cookies();
  const { url, key } = supabaseConfig();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(toSet) {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}

/** The signed-in user, or null. Verified with Supabase Auth, not just read from the cookie. */
export const getUser = cache(async () => {
  // One auth round trip per request, however many components ask who is signed in (React cache is per request, never shared between people).
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

/**
 * A client for work that continues after the response is sent (next/server `after`). It carries a copy of the
 * request's auth cookies, because request APIs are not available once the response is on its way.
 */
export async function createDetachedClient() {
  await connection();
  const snapshot = (await cookies()).getAll();
  const { url, key } = supabaseConfig();
  return createServerClient(url, key, { cookies: { getAll: () => snapshot, setAll() {} } });
}
