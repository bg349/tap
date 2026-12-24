import { createServerClient } from "@supabase/ssr";
import { isPrivatePath, NEXT_COOKIE, NEXT_MAX_AGE, safeNext } from "@/lib/auth/next";
import { NextResponse, type NextRequest } from "next/server";

// Keeps the Supabase session cookie fresh on each request.
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let response = NextResponse.next({ request });
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet) {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Reads the signed session locally (refreshing it when it expires) instead of asking Supabase on every request.
  // Pages still verify the user with Supabase (getUser) before showing anything private, and the database enforces access.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    // A signed-out visitor opened a private page (a push alert, a shared profile link): remember it so signing in lands them there.
    // Only real page loads count, not link prefetches or app-internal requests.
    const h = request.headers;
    const isPage = request.method === "GET" && (h.get("accept") ?? "").includes("text/html") && !h.has("next-router-prefetch") && !h.has("rsc") && h.get("purpose") !== "prefetch";
    if (isPage && isPrivatePath(request.nextUrl.pathname)) {
      const dest = safeNext(request.nextUrl.pathname + request.nextUrl.search);
      if (dest) response.cookies.set(NEXT_COOKIE, dest, { path: "/", maxAge: NEXT_MAX_AGE, sameSite: "lax", httpOnly: true });
    }
    return response;
  }

  // Signed-in users without a finished profile go to onboarding. A cookie caches
  // "done" so most requests skip the database. Lookup failures never block anyone.
  const path = request.nextUrl.pathname;
  const exempt = ["/onboarding", "/auth", "/login", "/signup", "/forgot-password", "/reset-password", "/terms", "/privacy"].some(
    (p) => path === p || path.startsWith(`${p}/`),
  );
  if (exempt || request.cookies.get("tap_onboarded")?.value === "1") return response;

  const { data: profile, error } = await supabase.from("profiles").select("onboarded").eq("id", userId).maybeSingle();
  if (error) return response;
  if (profile?.onboarded) {
    response.cookies.set("tap_onboarded", "1", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return response;
  }
  // No row yet (just signed up) or not finished: onboarding creates/completes it.
  if (request.method === "GET" && !request.headers.has("next-action")) {
    return NextResponse.redirect(new URL("/onboarding", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
