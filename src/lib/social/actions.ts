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

export async function acceptFriendRequest(friendshipId: string) {
  await acceptFriend(friendshipId);
}

/** Decline, cancel a sent request, or unfriend: all just delete the row. */
export async function removeFriendship(friendshipId: string) {
  await removeFriend(friendshipId);
}

/** Result of a friend action, so buttons can show the truth: ok false means nothing changed. */
export type FriendResult = { ok: boolean };

/** Ask to be friends. Safe to repeat: an existing request or friendship is left alone, and a request they already sent me is accepted. */
export async function requestFriend(userId: string): Promise<FriendResult> {
  const { user, supabase } = await me();
  if (userId === user.id) return { ok: false };
  const { data: existing } = await supabase
    .from("friendships")
    .select("id,requester,status")
    .or(`and(requester.eq.${user.id},addressee.eq.${userId}),and(requester.eq.${userId},addressee.eq.${user.id})`)
    .maybeSingle();
  let error = null;
  if (!existing) {
    ({ error } = await supabase.from("friendships").insert({ requester: user.id, addressee: userId, status: "pending" }));
  } else if (existing.status === "pending" && existing.requester === userId) {
    ({ error } = await supabase.from("friendships").update({ status: "accepted" }).eq("id", existing.id));
  }
  refresh();
  return { ok: !error };
}

export async function acceptFriend(friendshipId: string): Promise<FriendResult> {
  const { user, supabase } = await me();
  const { error } = await supabase.from("friendships").update({ status: "accepted" }).eq("id", friendshipId).eq("addressee", user.id);
  refresh();
  return { ok: !error };
}

export async function removeFriend(friendshipId: string): Promise<FriendResult> {
  const { supabase } = await me();
  const { error } = await supabase.from("friendships").delete().eq("id", friendshipId);
  refresh();
  return { ok: !error };
}

/** Result of a reaction: error is a short, kind sentence the UI can show as is. */
export type ReactionResult = { ok: boolean; error?: string };

/** Toggle my reaction on a post. mode "set" never removes (used by story quick-reactions). */
export async function toggleReaction(itemId: string, emoji: string, mode: "toggle" | "set" = "toggle"): Promise<ReactionResult> {
  const { user, supabase } = await me();
  if (!isSingleEmoji(emoji)) return { ok: false, error: "That emoji can't be used." };
  const { data: existing } = await supabase
    .from("reactions").select("emoji").eq("item_id", itemId).eq("user_id", user.id).maybeSingle();
  let error: { code?: string; message: string } | null = null;
  if (existing?.emoji === emoji) {
    if (mode === "toggle") ({ error } = await supabase.from("reactions").delete().eq("item_id", itemId).eq("user_id", user.id));
  } else if (existing) {
    ({ error } = await supabase.from("reactions").update({ emoji }).eq("item_id", itemId).eq("user_id", user.id));
  } else {
    ({ error } = await supabase.from("reactions").insert({ item_id: itemId, user_id: user.id, emoji }));
  }
  refresh();
  if (error) return { ok: false, error: error.code === "P0001" ? error.message : "Couldn't save that reaction. Try again." };
  return { ok: true };
}

/** What a privacy switch reports back: it only says `ok` when the database confirmed the change. */
export type Saved = { ok: boolean };

export async function setAudience(source: string, audience: "only-me" | "friends"): Promise<Saved> {
  const { user, supabase } = await me();
  if (audience !== "only-me" && audience !== "friends") return { ok: false };
  // Reading the row back is the proof: an update that matched nothing is not "saved".
  const { data, error } = await supabase.from("connections").update({ audience }).eq("user_id", user.id).eq("source", source).select("audience");
  refresh();
  return { ok: !error && data?.length === 1 && data[0].audience === audience };
}

/** Pause or resume sharing for one linked app. Enforced in the database (feed visibility + sync). */
export async function setSourcePaused(source: string, paused: boolean): Promise<Saved> {
  const { user, supabase } = await me();
  const { data, error } = await supabase.from("connections").update({ paused: Boolean(paused) }).eq("user_id", user.id).eq("source", source).select("paused");
  revalidatePath("/", "layout");
  return { ok: !error && data?.length === 1 && data[0].paused === Boolean(paused) };
}

/** Master switch: pause or resume sharing from every app at once. */
export async function setAllPaused(paused: boolean): Promise<Saved> {
  const { user, supabase } = await me();
  const { data, error } = await supabase.from("profiles").update({ sharing_paused: Boolean(paused) }).eq("id", user.id).select("sharing_paused");
  revalidatePath("/", "layout");
  return { ok: !error && data?.length === 1 && data[0].sharing_paused === Boolean(paused) };
}

/** Permanently remove one of my own activity items. A tombstone stops sync from re-adding it. */
export async function deleteMyItem(itemId: string): Promise<Saved> {
  const { supabase } = await me();
  const { data, error } = await supabase.rpc("delete_my_item", { p_item: itemId });
  revalidatePath("/", "layout");
  return { ok: !error && data === true };
}

/** Start a private session: sharing is paused for N minutes and anything during it stays hidden. */
export async function startPrivateSession(minutes: number): Promise<Saved> {
  const { supabase } = await me();
  const m = Math.floor(Number(minutes));
  if (!Number.isFinite(m) || m < 1 || m > 10080) return { ok: false };
  const { error } = await supabase.rpc("start_private_session", { p_minutes: m });
  revalidatePath("/", "layout");
  return { ok: !error };
}

export async function endPrivateSession(): Promise<Saved> {
  const { supabase } = await me();
  const { error } = await supabase.rpc("end_private_session");
  revalidatePath("/", "layout");
  return { ok: !error };
}

/** Block: removes any friendship and hides you from each other. */
export async function blockUser(userId: string): Promise<Saved> {
  const { supabase } = await me();
  const { error } = await supabase.rpc("block_user", { p_user: userId });
  if (error) return { ok: false }; // never leave the page as if the block worked
  revalidatePath("/", "layout");
  redirect("/friends");
}

export async function unblockUser(userId: string) {
  const { user, supabase } = await me();
  await supabase.from("blocks").delete().eq("blocker", user.id).eq("blocked", userId);
  revalidatePath("/", "layout");
}

/** Mute: hide their activity from your feed. They are never told. */
export async function muteUser(userId: string): Promise<Saved> {
  const { supabase } = await me();
  const { error } = await supabase.rpc("mute_user", { p_user: userId });
  revalidatePath("/", "layout");
  return { ok: !error };
}

export async function unmuteUser(userId: string): Promise<Saved> {
  const { user, supabase } = await me();
  const { error } = await supabase.from("mutes").delete().eq("muter", user.id).eq("muted", userId);
  revalidatePath("/", "layout");
  return { ok: !error };
}

/** Hide me from friends' leaderboards (and circle boards). Friends are never told. */
export async function setHideFromLeaderboards(hide: boolean): Promise<{ ok: boolean }> {
  const { user, supabase } = await me();
  const { error } = await supabase.from("profiles").update({ hide_from_leaderboards: Boolean(hide) }).eq("id", user.id);
  revalidatePath("/", "layout");
  // Never pretend a privacy switch worked: if the database can't store it, say so.
  return { ok: !error };
}

/** How far back friends can browse my TapCap archive: 1, 7, 30 or 90 days, or null for all time. */
export async function setTapcapDays(days: number | null): Promise<{ ok: boolean }> {
  const { user, supabase } = await me();
  const v = days === null ? null : [1, 7, 30, 90].includes(days) ? days : null;
  const { error } = await supabase.from("profiles").update({ tapcap_days: v }).eq("id", user.id);
  revalidatePath("/", "layout");
  return { ok: !error };
}
