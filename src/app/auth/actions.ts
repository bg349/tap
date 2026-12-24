"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { chesscom } from "@/lib/providers/chesscom";
import { landingAfterAuth, pendingNext } from "@/lib/auth/landing";
import { createClient, supabaseConfig } from "@/lib/supabase/server";

export type FormState = { error?: string; notice?: string; values?: Record<string, string> } | undefined;

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** The link in confirmation emails: remembers where the person was headed when they started. */
async function confirmUrl() {
  const next = await pendingNext();
  return `${await siteOrigin()}/auth/confirm?next=${encodeURIComponent(next ?? "/")}`;
}

async function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

export async function signUp(_prev: FormState, form: FormData): Promise<FormState> {
  const email = field(form, "email");
  const password = String(form.get("password") ?? "");
  const rawChess = field(form, "chesscom");
  const values = { email, chesscom: rawChess };

  if (!email.includes("@")) return { error: "Enter a valid email.", values };
  if (password.length < 8) return { error: "Use at least 8 characters for your password.", values };

  let chess: string | undefined;
  if (rawChess) {
    const invalid = chesscom.validateAccount(rawChess);
    if (invalid) return { error: invalid, values };
    chess = chesscom.normalizeAccount(rawChess);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: chess ? { chesscom: chess } : {},
      emailRedirectTo: await confirmUrl(),
    },
  });
  if (error) return { error: error.message, values };

  // Supabase returns a user with no identities when the email is already registered.
  if (data.user && data.user.identities?.length === 0) {
    return { error: "That email already has an account. Try signing in.", values };
  }
  if (data.session && data.user) redirect(await landingAfterAuth(supabase, data.user.id));
  return { notice: `We emailed a confirmation link to ${email}.`, values: { email } };
}

export async function resendConfirmation(_prev: FormState, form: FormData): Promise<FormState> {
  const email = field(form, "email");
  if (!email.includes("@")) return { error: "Enter a valid email." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: await confirmUrl() },
  });
  if (error) {
    return { error: /rate|seconds|too many/i.test(error.message) ? "Too many emails. Wait a minute, then try again." : "Couldn't resend right now. Try again in a minute." };
  }
  return { notice: "Sent again. It can take a minute, so check spam too." };
}

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = field(form, "email");
  const password = String(form.get("password") ?? "");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const message = /confirm/i.test(error.message)
      ? "Confirm your email first. The link is in your inbox."
      : "That email and password don't match.";
    return { error: message, values: { email } };
  }
  redirect(await landingAfterAuth(supabase, data.user.id));
}

export async function requestPasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const email = field(form, "email");
  if (!email.includes("@")) return { error: "Enter a valid email.", values: { email } };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/auth/confirm?next=/reset-password`,
  });
  if (error && /rate|seconds|too many/i.test(error.message)) {
    return { error: "Too many requests. Wait a minute and try again.", values: { email } };
  }
  // Same message whether or not the email has an account, so nobody can probe for accounts.
  return { notice: "If that email has a Tap account, a reset link is on its way. Check your inbox and spam." };
}

export async function updatePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (password !== confirm) return { error: "The two passwords don't match." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "This reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect("/?reset=1");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

const OAUTH_PROVIDERS = { google: "Google", apple: "Apple" } as const;
type OAuthProvider = keyof typeof OAUTH_PROVIDERS;

/** Which social sign-ins are switched on in Supabase. Empty if Supabase can't be reached. */
async function enabledProviders(): Promise<Record<string, boolean>> {
  try {
    const { url, key } = supabaseConfig();
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, cache: "no-store" });
    if (!res.ok) return {};
    const body = (await res.json()) as { external?: Record<string, boolean> };
    return body.external ?? {};
  } catch {
    return {};
  }
}

export async function signInWithProvider(_prev: FormState, form: FormData): Promise<FormState> {
  const provider = field(form, "provider") as OAuthProvider;
  const name = OAUTH_PROVIDERS[provider];
  if (!name) return { error: "That sign-in option isn't available." };

  const enabled = await enabledProviders();
  if (!enabled[provider]) {
    return { error: `${name} sign-in isn't switched on yet. Use email for now.` };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: await confirmUrl(), skipBrowserRedirect: true },
  });
  if (error || !data.url) return { error: `Couldn't reach ${name} right now. Try again.` };
  redirect(data.url);
}
