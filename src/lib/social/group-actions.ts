"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";

async function me() {
  const user = await getUser();
  if (!user) redirect("/login");
  return { user, supabase: await createClient() };
}

const clean = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim().slice(0, 30) : "");

export async function createGroup(formData: FormData) {
  const { user, supabase } = await me();
  const name = clean(formData.get("name"));
  if (!name) return;
  const { data } = await supabase.from("friend_groups").insert({ owner_id: user.id, name }).select("id").single();
  revalidatePath("/", "layout");
  redirect(data ? `/groups/${data.id}?edit=1` : "/groups");
}

export async function renameGroup(groupId: string, formData: FormData) {
  const { supabase } = await me();
  const name = clean(formData.get("name"));
  if (!name) return;
  await supabase.from("friend_groups").update({ name }).eq("id", groupId);
  revalidatePath("/", "layout");
}

export async function deleteGroup(groupId: string) {
  const { supabase } = await me();
  await supabase.from("friend_groups").delete().eq("id", groupId);
  revalidatePath("/", "layout");
  redirect("/groups");
}

/** Replace the member list with the ticked friends. RLS rejects anyone who isn't a friend. */
export async function saveMembers(groupId: string, formData: FormData) {
  const { supabase } = await me();
  const want = new Set(formData.getAll("m").filter((v): v is string => typeof v === "string"));
  const { data: cur } = await supabase.from("friend_group_members").select("friend_id").eq("group_id", groupId);
  const have = new Set((cur ?? []).map((r) => r.friend_id as string));
  const remove = [...have].filter((id) => !want.has(id));
  const add = [...want].filter((id) => !have.has(id));
  if (remove.length) await supabase.from("friend_group_members").delete().eq("group_id", groupId).in("friend_id", remove);
  for (const id of add) await supabase.from("friend_group_members").insert({ group_id: groupId, friend_id: id });
  revalidatePath("/", "layout");
  redirect(`/groups/${groupId}`);
}

export async function createCircleInvite(circleId: string, formData: FormData) {
  const { supabase } = await me();
  const raw = formData.get("days");
  const days = raw === "never" ? null : [1, 7, 30].includes(Number(raw)) ? Number(raw) : 7;
  await supabase.rpc("circle_invite_create", { p_circle: circleId, p_days: days });
  revalidatePath(`/groups/${circleId}`);
}

export async function revokeCircleInvite(circleId: string) {
  const { supabase } = await me();
  await supabase.rpc("circle_invite_revoke", { p_circle: circleId });
  revalidatePath(`/groups/${circleId}`);
}

/** Join through a link: returns to the circle page with the outcome. */
export async function joinCircle(token: string) {
  const { supabase } = await me();
  const { data } = await supabase.rpc("circle_invite_redeem", { p_token: token });
  (await cookies()).delete("tap_circle");
  revalidatePath("/", "layout");
  redirect(`/circle/${token}?r=${typeof data === "string" ? data : "invalid"}`);
}
