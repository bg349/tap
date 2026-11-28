import { createClient, getUser } from "@/lib/supabase/server";
import { PrivateSessionControl } from "./PrivateSessionControl";

/** Fetches my active private session (if any) and renders the control. */
export async function PrivateSession({ variant }: { variant: "side" | "top" | "card" }) {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("private_windows").select("ends_at").eq("user_id", user.id).gt("ends_at", new Date().toISOString())
    .lte("starts_at", new Date().toISOString()).order("ends_at", { ascending: false }).limit(1).maybeSingle();
  return <PrivateSessionControl endsAt={data?.ends_at ?? null} variant={variant} />;
}
