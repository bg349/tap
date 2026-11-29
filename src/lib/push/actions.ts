"use server";

import { createClient, getUser } from "@/lib/supabase/server";

export type PushPrefs = { friend_request: boolean; friend_accepted: boolean; reaction: boolean; comment: boolean; join_in: boolean; tapcap: boolean };
const KEYS = ["friend_request", "friend_accepted", "reaction", "comment", "join_in", "tapcap"] as const;

export async function savePushSubscription(sub: { endpoint: string; p256dh: string; auth: string }, ua: string) {
  const user = await getUser();
  if (!user) return { ok: false as const, error: "Sign in first." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_subscribe", {
    p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_ua: ua.slice(0, 200),
  });
  if (error) return { ok: false as const, error: error.message.includes("too many") ? "Too many devices already." : "Couldn't turn notifications on." };
  return { ok: true as const };
}

export async function removePushSubscription(endpoint: string) {
  const user = await getUser();
  if (!user) return;
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", user.id);
}

export async function setPushPref(key: (typeof KEYS)[number], value: boolean) {
  const user = await getUser();
  if (!user || !KEYS.includes(key)) return;
  const supabase = await createClient();
  await supabase.from("push_prefs").upsert({ user_id: user.id, [key]: value, updated_at: new Date().toISOString() });
}

/** Hour (0-23, local) for the daily TapCap, or null for Auto. */
export async function setTapcapHour(hour: number | null) {
  const user = await getUser();
  if (!user) return;
  if (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23)) return;
  const supabase = await createClient();
  await supabase.from("push_prefs").upsert({ user_id: user.id, tapcap_hour: hour, updated_at: new Date().toISOString() });
}

/** Remembers the browser's time zone so the daily TapCap arrives at the right local time. */
export async function saveTimeZone(tz: string) {
  const user = await getUser();
  if (!user || typeof tz !== "string" || tz.length > 64) return;
  const supabase = await createClient();
  await supabase.rpc("set_my_tz", { p_tz: tz });
}

/** Quiet hours: local start/end hours (0-23), or null to turn them off. */
export async function setQuietHours(start: number | null, end: number | null) {
  const user = await getUser();
  if (!user) return;
  const ok = (n: number) => Number.isInteger(n) && n >= 0 && n <= 23;
  if (start !== null && (end === null || !ok(start) || !ok(end))) return;
  const supabase = await createClient();
  await supabase.from("push_prefs").upsert({
    user_id: user.id,
    quiet_start: start === null ? null : start,
    quiet_end: start === null ? null : end,
    updated_at: new Date().toISOString(),
  });
}
