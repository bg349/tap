"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/app/auth/actions";
import { chesscom } from "@/lib/providers/chesscom";
import { lastfm } from "@/lib/providers/lastfm";
import { letterboxd } from "@/lib/providers/letterboxd";
import { xbox } from "@/lib/providers/xbox";
import { lichess } from "@/lib/providers/lichess";
import { reddit } from "@/lib/providers/reddit";
import { twitch } from "@/lib/providers/twitch";
import { github } from "@/lib/providers/github";
import { roblox } from "@/lib/providers/roblox";
import { duolingo } from "@/lib/providers/duolingo";
import { anilist } from "@/lib/providers/anilist";
import { bluesky } from "@/lib/providers/bluesky";
import { listenbrainz } from "@/lib/providers/listenbrainz";
import { mastodon } from "@/lib/providers/mastodon";
import { hackernews } from "@/lib/providers/hackernews";
import { codeforces } from "@/lib/providers/codeforces";
import { youtube } from "@/lib/providers/youtube";
import { ensureProfile } from "@/lib/supabase/profile";
import { createClient, getUser } from "@/lib/supabase/server";
import { hevy } from "@/lib/providers/hevy";
import { fetchHevyUser, HevyAuthError } from "@/lib/providers/hevy/api";
import { CODE_SERVICES, isCodeSource, type CodeSource } from "./config";
import { inspectCode } from "./check";
import { finishXboxLink } from "./xbox-link";
import { isInstantSource } from "./instant";
import { firstSync } from "./first-sync";
import type { LinkState } from "./config";

const providers = { chesscom, lastfm, letterboxd, xbox, lichess, duolingo, reddit, twitch, github, roblox, anilist, bluesky, hackernews, codeforces, youtube, listenbrainz, mastodon } as const;

/** Step 1: the user names the account; we hand back a one-time code to put on its public profile. */
export async function startVerification(_prev: LinkState, form: FormData): Promise<LinkState> {
  const user = await getUser();
  if (!user) redirect("/login");
  const source = String(form.get("source") ?? "");
  if (!isCodeSource(source)) return { error: "That service isn't supported." };
  const raw = String(form.get("account") ?? "").trim();
  const supabase = await createClient();
  await ensureProfile(supabase, user);

  if (!raw) return { error: "Enter your username first.", values: { account: raw } };
  const p = providers[source];
  const invalid = p.validateAccount(raw);
  if (invalid) return { error: invalid, values: { account: raw } };
  const account = p.normalizeAccount(raw);

  if (isInstantSource(source)) {
    // null means the database step for instant linking isn't installed yet: carry on with the normal code flow.
    const instant = await instantLink(supabase, user.id, source, account, raw, Boolean(form.get("retry")));
    if (instant) return instant;
  }

  if (source !== "xbox") {
    // Catch a typo now, before a code is issued, instead of after the person has pasted it into the wrong account's profile.
    const found = await p.fetchAccount(account).catch(() => null);
    if (found && !found.ok && found.error === "not_found") {
      return { error: `${CODE_SERVICES[source].name} says “${raw}” doesn't exist. Check the spelling, then try again.`, values: { account: raw } };
    }
  }

  const { data: code, error } = await supabase.rpc("start_verification", { p_source: source, p_account: account });
  if (error) return { error: "Couldn't start verification. Try again.", values: { account: raw } };
  revalidatePath("/account");
  if (!code && form.get("retry")) {
    // Already verified and the owner pressed "Retry now": clear the failure count so the next background run tries again straight away.
    const secret = process.env.CRON_SECRET;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (secret && url && key) {
      const db = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      await db.rpc("cron_ingest", { p_secret: secret, target: user.id, p_source: source, rows: [] });
    }
    return { notice: "Okay, Tap will try again within a minute.", values: { account } };
  }
  if (source === "xbox" && code) {
    // Xbox verification is switched off: typing a gamertag links it straight away (first Tap account to claim it keeps it).
    const done = await finishXboxLink(supabase, user.id, account, code);
    if (done === "taken") return { error: `Another Tap account has already linked “${account}”.`, values: { account } };
    if (done !== "ok") return { error: "Couldn't link that gamertag. Try again.", values: { account } };
    revalidatePath("/account");
    const first = await firstSync(supabase, user.id, "xbox", account);
    return { notice: "Xbox linked.", values: { account }, linked: true, ...first };
  }
  return { notice: code ? "Code ready. Follow the steps below." : "Already verified.", values: { account } };
}

/**
 * Instant link: typing the username links it. The account must exist and be reachable; the link is stored as unproven
 * (friends see it marked Unverified, never anyone wider) and the owner can still verify later to earn the mark.
 */
async function instantLink(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, source: CodeSource, account: string, raw: string, retry: boolean): Promise<LinkState | null> {
  const name = CODE_SERVICES[source].name;
  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !key) return { error: "Linking isn't switched on yet. Check back soon.", values: { account: raw } };
  const db = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  if (retry) {
    // "Try again now": clear the failure count so the next background run tries straight away.
    await db.rpc("cron_ingest", { p_secret: secret, target: userId, p_source: source, rows: [] });
    return { notice: "Okay, Tap will try again within a minute.", values: { account } };
  }
  const found = await providers[source].fetchAccount(account);
  if (!found.ok) {
    return { error: found.error === "not_found" ? `${name} says “${raw}” doesn't exist. Check the spelling.` : `Couldn't reach ${name} just now. Try again in a moment.`, values: { account: raw } };
  }
  const { data: result, error } = await db.rpc("claim_account", { p_secret: secret, p_user: userId, p_source: source, p_account: account });
  if (error && (error.code === "PGRST202" || /could not find the function/i.test(error.message))) return null;
  if (error) return { error: "Couldn't link that account. Try again.", values: { account: raw } };
  if (result === "taken") return { error: `Someone on Tap has already verified “${account}”, so it can't be linked here.`, values: { account: raw } };
  if (result === "slow") return { error: "That's a lot of linking in a short time. Try again in a little while.", values: { account: raw } };
  if (result === "verified") return { notice: "Already linked and verified.", values: { account } };
  if (result !== "ok") return { error: "Couldn't link that account. Try again.", values: { account: raw } };
  const first = await firstSync(supabase, userId, source, account);
  revalidatePath("/account");
  return { notice: `${name} linked.`, values: { account }, linked: true, ...first };
}

/** Read one of the owner's links. Works before and after pending-sql/instant_link.sql (the unproven column may not exist yet). */
async function readConnection(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, source: string) {
  const cols = "external_username, verify_code, verify_expires_at, verified_at";
  type R = { external_username: string | null; verify_code: string | null; verify_expires_at: string | null; verified_at: string | null; unproven?: boolean };
  const a = await supabase.from("connections").select(`${cols}, unproven`).eq("user_id", userId).eq("source", source).maybeSingle<R>();
  if (!a.error) return a.data;
  const b = await supabase.from("connections").select(cols).eq("user_id", userId).eq("source", source).maybeSingle<R>();
  return b.data;
}

/** Start the optional ownership proof on a link that is already working (the link stays visible, marked Unverified). */
export async function proveClaim(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login");
  const source = String(form.get("source") ?? "");
  if (!isCodeSource(source)) return { error: "That service isn't supported." };
  const supabase = await createClient();
  const { data: code, error } = await supabase.rpc("begin_proof", { p_source: source });
  if (error || !code) return { error: "Couldn't start verification. Try again." };
  revalidatePath("/account");
  return { notice: "Code ready. Follow the steps below." };
}

/** Step 2: read the public profile, look for the code, and only then mark the link verified. */
export async function checkVerification(_prev: LinkState, form: FormData): Promise<LinkState> {
  const user = await getUser();
  if (!user) redirect("/login");
  const source = String(form.get("source") ?? "");
  if (!isCodeSource(source)) return { error: "That service isn't supported." };
  const name = CODE_SERVICES[source].name;
  const supabase = await createClient();

  const row = await readConnection(supabase, user.id, source);
  if (row?.verified_at && !row.unproven) return { notice: "Already verified." };
  if (!row?.verify_code || !row.external_username) return { error: "Start verification first." };
  if (new Date(row.verify_expires_at ?? 0) < new Date()) {
    return { error: "That code expired. Press “Get a new code” and try again." };
  }

  // "quiet" = Tap checking by itself while the person is away: a code that isn't there yet is just "waiting", not an error.
  const quiet = form.get("quiet") === "1";
  const { result: proof, missing, retryMs } = await inspectCode(source as CodeSource, row.external_username, row.verify_code);
  // A busy or rate-limiting service says nothing about the code or the username: just keep trying, never show an error.
  if (proof === "busy" || proof === "unreachable") return { waiting: true, busy: true, retryMs: Math.min(retryMs ?? 30_000, 120_000) };
  if (proof === "no_such_account") {
    return { error: `${name} can't show us a public profile for “${row.external_username}”. Check the spelling, and make sure the profile isn't private. To use another username, type it above and press “Get a new code”.` };
  }
  if (proof === "missing") {
    if (quiet) return { waiting: true };
    const where = CODE_SERVICES[source].field;
    if (missing === "partial") return { error: `We can see the start of your code on ${name}, but not all of it. Copy the code again and paste the whole thing into ${where}, then save.` };
    if (missing === "older") return { error: `We can see an older Tap code on ${name}, not this one. Delete it, paste the new code into ${where}, and save.` };
    return { error: `We couldn't see your code on ${row.external_username}'s ${name} profile yet. Check that it's in ${where} and that you pressed save. Changes can take a few seconds to show.` };
  }

  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !key) return { error: "Verification isn't switched on yet. Check back soon." };
  const db = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: result, error } = await db.rpc("finish_verification", {
    p_secret: secret,
    p_user: user.id,
    p_source: source,
    p_account: row.external_username,
    p_code: row.verify_code,
  });
  if (error) return { error: "Couldn't finish verifying. Try again." };
  if (result === "taken") {
    return { error: `Another Tap account has already verified “${row.external_username}”. If it's yours, contact support.` };
  }
  if (result !== "ok") return { error: "That code expired. Press “Get a new code” and try again." };
  // New links share with friends by default (the owner can switch to Only me any time).
  // Only a brand-new link gets the Friends default; someone proving a link that already works keeps the audience they chose.
  if (!row.verified_at) await supabase.from("connections").update({ audience: "friends" }).eq("user_id", user.id).eq("source", source).eq("audience", "only-me");
  revalidatePath("/account");
  const first = await firstSync(supabase, user.id, source, row.external_username);
  return { notice: `${name} verified.`, linked: true, ...first };
}

/** Remove a link (verified or not). */
export async function unlinkAccount(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login");
  const source = String(form.get("source") ?? "");
  const supabase = await createClient();
  // Clear the app's activity first: if that fails the link stays, so old activity can never come back to friends on a later re-link.
  const cleared = await supabase.from("items").delete().eq("user_id", user.id).eq("source", source);
  if (cleared.error) return { error: "Couldn't unlink right now, so nothing changed. Try again." };
  const { error } = await supabase.from("connections").delete().eq("user_id", user.id).eq("source", source);
  if (error) return { error: "Couldn't unlink right now. Try again." };
  revalidatePath("/account");
  return { notice: "Unlinked. Its activity is removed from Tap and your friends can no longer see it." };
}

/** Link Hevy with the owner's API key: Hevy accepting the key is the proof of ownership. */
export async function linkHevy(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getUser();
  if (!user) redirect("/login");
  const key = hevy.normalizeAccount(String(form.get("key") ?? ""));
  const invalid = hevy.validateAccount(key);
  if (invalid) return { error: invalid };
  const supabase = await createClient();
  await ensureProfile(supabase, user);

  let name: string;
  try {
    name = (await fetchHevyUser(key)).name;
  } catch (e) {
    return { error: e instanceof HevyAuthError ? "Hevy didn't accept that key. Copy it again from Hevy's developer settings." : "Couldn't reach Hevy just now. Try again in a moment." };
  }
  const secret = process.env.CRON_SECRET;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!secret || !url || !anon) return { error: "Linking isn't switched on yet. Check back soon." };
  const db = createPlainClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: result, error } = await db.rpc("link_with_secret", { p_secret: secret, p_user: user.id, p_source: "hevy", p_account: name, p_token: key });
  if (error) return { error: "Couldn't finish linking. Try again." };
  if (result === "taken") return { error: `Another Tap account has already linked the Hevy user “${name}”.` };
  if (result !== "ok") return { error: "Couldn't finish linking. Try again." };
  revalidatePath("/account");
  return { notice: `Hevy linked as ${name}.` };
}
