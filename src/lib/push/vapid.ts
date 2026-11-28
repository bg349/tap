import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import * as webpush from "web-push";

export interface Vapid { public_key: string; private_key: string }

/** The VAPID keypair is stored only in the database; create it on first use. */
export async function ensureVapid(db: SupabaseClient, secret: string): Promise<Vapid | null> {
  const read = async () => {
    const { data } = await db.rpc("push_vapid", { p_secret: secret });
    return (data as Vapid[] | null)?.[0] ?? null;
  };
  const existing = await read();
  if (existing) return existing;
  const fresh = webpush.generateVAPIDKeys();
  await db.rpc("push_vapid_set", { p_secret: secret, p_public: fresh.publicKey, p_private: fresh.privateKey });
  return read();
}
