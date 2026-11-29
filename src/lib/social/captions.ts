"use server";

import { revalidatePath } from "next/cache";
import { CAPTION_MAX } from "@/lib/social/caption-limits";
import { hasProfanity } from "@/lib/social/profanity";
import { createClient, getUser } from "@/lib/supabase/server";

/** Add, change or (with empty text) remove the caption on one of my own taps. RLS enforces ownership. */
export async function setCaption(itemId: string, body: string): Promise<{ error?: string }> {
  const user = await getUser();
  if (!user) return { error: "Sign in first." };
  const text = body.trim().replace(/\s+/g, " ");
  const supabase = await createClient();
  if (!text) {
    await supabase.from("item_captions").delete().eq("item_id", itemId);
  } else {
    if ([...text].length > CAPTION_MAX) return { error: `Keep it under ${CAPTION_MAX} characters.` };
    if (hasProfanity(text)) return { error: "Please keep it friendly: that caption has language we don't allow." };
    const { error } = await supabase
      .from("item_captions")
      .upsert({ item_id: itemId, user_id: user.id, body: text, updated_at: new Date().toISOString() }, { onConflict: "item_id" });
    if (error) return { error: "Couldn't save that caption." };
  }
  revalidatePath("/", "layout");
  return {};
}
