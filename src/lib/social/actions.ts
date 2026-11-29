"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isSingleEmoji } from "@/lib/emoji";
import { createClient, getUser } from "@/lib/supabase/server";

async function me() {
  const user = await getUser();
  if (!user) redirect("/login");
  return { user, supabase: await createClient() };
}

function refresh() {
  revalidatePath("/", "layout");
}

export async function sendFriendRequest(userId: string) {
  const { user, supabase } = await me();
  if (userId === user.id) return;
  // If they already asked me, accept instead of making a second row.
  const { data: theirs } = await supabase
    .from("friendships").select("id").eq("requester", userId).eq("addressee", user.id).maybeSingle();
  if (theirs) {
    await supabase.from("friendships").update({ status: "accepted" }).eq("id", theirs.id);
  } else {
    await supabase.from("friendships").insert({ requester: user.id, addressee: userId, status: "pending" });
  }
  refresh();
}

export async function acceptFriendRequest(friendshipId: string) {
  const { user, supabase } = await me();
  await supabase.from("friendships").update({ status: "accepted" }).eq("id", friendshipId).eq("addressee", user.id);
  refresh();
}

/** Decline, cancel a sent request, or unfriend: all just delete the row. */
export async function removeFriendship(friendshipId: string) {
  const { supabase } = await me();
  await supabase.from("friendships").delete().eq("id", friendshipId);
  refresh();
}

export async function toggleReaction(itemId: string, emoji: string) {
  const { user, supabase } = await me();
  if (!isSingleEmoji(emoji)) return;
  const { data: existing } = await supabase
    .from("reactions").select("emoji").eq("item_id", itemId).eq("user_id", user.id).maybeSingle();
  if (existing?.emoji === emoji) {
    await supabase.from("reactions").delete().eq("item_id", itemId).eq("user_id", user.id);
  } else if (existing) {
    await supabase.from("reactions").update({ emoji }).eq("item_id", itemId).eq("user_id", user.id);
  } else {
    await supabase.from("reactions").insert({ item_id: itemId, user_id: user.id, emoji });
  }
  refresh();
}

export async function setAudience(source: string, audience: "only-me" | "friends") {
  const { user, supabase } = await me();
  if (audience !== "only-me" && audience !== "friends") return;
  await supabase.from("connections").update({ audience }).eq("user_id", user.id).eq("source", source);
  refresh();
}

/** Pause or resume sharing for one linked app. Enforced in the database (feed visibility + sync). */
export async function setSourcePaused(source: string, paused: boolean) {
  const { user, supabase } = await me();
  await supabase.from("connections").update({ paused: Boolean(paused) }).eq("user_id", user.id).eq("source", source);
  revalidatePath("/", "layout");
}

/** Master switch: pause or resume sharing from every app at once. */
export async function setAllPaused(paused: boolean) {
  const { user, supabase } = await me();
  await supabase.from("profiles").update({ sharing_paused: Boolean(paused) }).eq("id", user.id);
  revalidatePath("/", "layout");
}

/** Permanently remove one of my own activity items. A tombstone stops sync from re-adding it. */
export async function deleteMyItem(itemId: string) {
  const { supabase } = await me();
  await supabase.rpc("delete_my_item", { p_item: itemId });
  revalidatePath("/", "layout");
}

/** Start a private session: sharing is paused for N minutes and anything during it stays hidden. */
export async function startPrivateSession(minutes: number) {
  const { supabase } = await me();
  const m = Math.floor(Number(minutes));
  if (!Number.isFinite(m) || m < 1 || m > 10080) return;
  await supabase.rpc("start_private_session", { p_minutes: m });
  revalidatePath("/", "layout");
}

export async function endPrivateSession() {
  const { supabase } = await me();
  await supabase.rpc("end_private_session");
  revalidatePath("/", "layout");
}

/** Block: removes any friendship and hides you from each other. */
export async function blockUser(userId: string) {
  const { supabase } = await me();
  await supabase.rpc("block_user", { p_user: userId });
  revalidatePath("/", "layout");
  redirect("/friends");
}

export async function unblockUser(userId: string) {
  const { user, supabase } = await me();
  await supabase.from("blocks").delete().eq("blocker", user.id).eq("blocked", userId);
  revalidatePath("/", "layout");
}

/** Mute: hide their activity from your feed. They are never told. */
export async function muteUser(userId: string) {
  const { supabase } = await me();
  await supabase.rpc("mute_user", { p_user: userId });
  revalidatePath("/", "layout");
}

export async function unmuteUser(userId: string) {
  const { user, supabase } = await me();
  await supabase.from("mutes").delete().eq("muter", user.id).eq("muted", userId);
  revalidatePath("/", "layout");
}

/** Ask to join a friend's live activity. The database checks friendship, blocks, mutes, private sessions and rate limits. */
export async function joinIn(friendId: string, source: string): Promise<"sent" | "slow" | "unavailable"> {
  const { supabase } = await me();
  const { data, error } = await supabase.rpc("join_in", { p_friend: friendId, p_source: source });
  if (error) return "unavailable";
  return data === "sent" || data === "slow" ? data : "unavailable";
}

/** Reply to someone who asked to join you. */
export async function tapBack(notificationId: string): Promise<"sent" | "expired" | "unavailable"> {
  const { supabase } = await me();
  const { data, error } = await supabase.rpc("tap_back", { p_notification: notificationId });
  if (error) return "unavailable";
  revalidatePath("/notifications");
  return data === "sent" || data === "expired" ? data : "unavailable";
}

/** Hide me from friends' leaderboards (and circle boards). Friends are never told. */
export async function setHideFromLeaderboards(hide: boolean) {
  const { user, supabase } = await me();
  await supabase.from("profiles").update({ hide_from_leaderboards: Boolean(hide) }).eq("id", user.id);
  revalidatePath("/", "layout");
}

/** How far back friends can browse my TapCap archive: 1, 7, 30 or 90 days, or null for all time. */
export async function setTapcapDays(days: number | null) {
  const { user, supabase } = await me();
  const v = days === null ? null : [1, 7, 30, 90].includes(days) ? days : null;
  await supabase.from("profiles").update({ tapcap_days: v }).eq("id", user.id);
  revalidatePath("/", "layout");
}
