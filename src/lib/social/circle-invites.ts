import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

export const CIRCLE_COOKIE = "tap_circle";
export { validToken } from "./circle-token";
import { validToken } from "./circle-token";

export interface CircleInvitePreview {
  circleName: string;
  ownerHandle: string;
  ownerName: string;
  ownerAvatar: string | null;
}

export async function circlePreview(supabase: SupabaseClient, token: string): Promise<CircleInvitePreview | null> {
  if (!validToken(token)) return null;
  const { data } = await supabase.rpc("circle_invite_preview", { p_token: token });
  const r = (data as { circle_name: string; owner_handle: string; owner_name: string; owner_avatar: string | null }[] | null)?.[0];
  return r ? { circleName: r.circle_name, ownerHandle: r.owner_handle, ownerName: r.owner_name, ownerAvatar: r.owner_avatar } : null;
}

export async function pendingCircleToken(): Promise<string | null> {
  const v = (await cookies()).get(CIRCLE_COOKIE)?.value;
  return v && validToken(v) ? v : null;
}

/** The owner's current link for a circle, if any (RLS: owner only). */
export async function loadInvite(supabase: SupabaseClient, circleId: string) {
  const { data } = await supabase.from("circle_invites").select("token,expires_at").eq("circle_id", circleId).maybeSingle();
  if (!data) return null;
  const expiresAt = data.expires_at as string | null;
  return { token: data.token as string, expiresAt, expired: !!expiresAt && new Date(expiresAt).getTime() < Date.now() };
}
