import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { landingAfterAuth } from "@/lib/auth/landing";
import { safeNext } from "@/lib/auth/next";
import { createClient } from "@/lib/supabase/server";

// Landing spot for the link in Supabase's confirmation email.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  // Only same-site paths: reject "//host", "/\\host" and absolute URLs (open redirect).
  const rawNext = searchParams.get("next") ?? "/";
  const next = /^\/(?![/\\])/.test(rawNext) && !/[\u0000-\u001f\\]/.test(rawNext) ? rawNext : "/";
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error("Missing code") };

  if (error) return NextResponse.redirect(new URL("/login?confirm=failed", origin));
  // Password-reset links keep their own page; sign-in links go where the person was headed (or onboarding first).
  if (next === "/" || safeNext(next)) {
    const { data } = await supabase.auth.getUser();
    if (data.user) return NextResponse.redirect(new URL(await landingAfterAuth(supabase, data.user.id, next), origin));
  }
  return NextResponse.redirect(new URL(next, origin));
}
