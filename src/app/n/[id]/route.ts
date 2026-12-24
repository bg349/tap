import { NextResponse, type NextRequest } from "next/server";
import { notificationTarget } from "@/lib/notifications/target";
import { createClient, getUser } from "@/lib/supabase/server";

/**
 * Push alerts open /n/<notification id>. We look the notification up as the signed-in person
 * (row-level security means only its owner can see it), mark it read, and send them to exactly
 * the thing it mentions. Anything odd falls back to the notifications list.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const go = (path: string) => NextResponse.redirect(new URL(path, req.url));
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return go("/notifications");
  const user = await getUser();
  if (!user) return go("/login");
  const supabase = await createClient();
  const { data: n } = await supabase
    .from("notifications").select("id,type,actor_id,item_id").eq("id", id).maybeSingle();
  if (!n) return go("/notifications");
  const [{ data: actor }, { data: item }] = await Promise.all([
    supabase.from("profiles").select("handle").eq("id", n.actor_id).maybeSingle(),
    n.item_id ? supabase.from("items").select("id").eq("id", n.item_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null);
  return go(notificationTarget({ type: n.type, handle: actor?.handle as string | undefined, itemExists: !!item, itemId: n.item_id as string | null }));
}
