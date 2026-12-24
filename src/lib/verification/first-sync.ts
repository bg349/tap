import "server-only";
import { createClient as createPlainClient, type SupabaseClient } from "@supabase/supabase-js";
import { getProvider } from "@/lib/providers/registry";
import { SITE_URL } from "@/lib/site";

export interface PreviewItem { id: string; title: string; detail: string | null; occurredAt: string }
export interface FirstLink { preview: PreviewItem[]; inviteUrl: string | null }

/**
 * Right after an app is linked: fetch its recent activity now (instead of waiting for the next background run), save it the same
 * way the background run does, and hand back what the owner's friends will see. Never throws: if the service is slow the
 * link still stands and the background refresh fills the feed a minute later.
 */
export async function firstSync(supabase: SupabaseClient, userId: string, source: string, account: string): Promise<FirstLink> {
  const out: FirstLink = { preview: [], inviteUrl: null };
  try {
    const provider = getProvider(source);
    const secret = process.env.CRON_SECRET;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (provider && !provider.needsSecret && !provider.wantsContext && secret && url && key) {
      const events = await Promise.race([
        provider.fetchEvents(account, { recent: [] }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000)),
      ]);
      const db = createPlainClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      await db.rpc("cron_ingest", {
        p_secret: secret,
        target: userId,
        p_source: source,
        rows: events.slice(0, 60).map((ev) => ({
          external_id: ev.externalId, kind: ev.kind, title: ev.title, detail: ev.detail ?? null, payload: ev.payload, occurred_at: ev.occurredAt,
        })),
      });
    }
  } catch {
    /* the background refresh will catch up */
  }
  try {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data } = await supabase
      .from("items")
      .select("id,title,detail,occurred_at")
      .eq("user_id", userId).eq("source", source).eq("hidden", false).gte("occurred_at", since)
      .order("occurred_at", { ascending: false }).limit(3);
    out.preview = (data ?? []).map((r: { id: string; title: string; detail: string | null; occurred_at: string }) => ({ id: r.id, title: r.title, detail: r.detail, occurredAt: r.occurred_at }));
    const { data: me } = await supabase.from("profiles").select("handle").eq("id", userId).maybeSingle();
    if (me?.handle) out.inviteUrl = `${SITE_URL}/invite/${me.handle}`;
  } catch {
    /* preview is a bonus */
  }
  return out;
}
