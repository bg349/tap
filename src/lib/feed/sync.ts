import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getProvider } from "@/lib/providers/registry";
import type { PriorItem } from "@/lib/providers/types";
import { secretClient } from "@/lib/supabase/service";
import { allowViewerRead } from "@/lib/sync/run";

/**
 * Pulls new activity for the signed-in user and their friends (whoever hasn't
 * synced in the last few minutes) and stores it as feed items. Safe to call on
 * every feed load: the database hands back only stale accounts and dedupes
 * events, so repeat calls are cheap.
 */
export async function syncFeed(supabase: SupabaseClient, opts: { maxAge?: string; onlyUserId?: string; onlySource?: string; reportLinked?: boolean } = {}) {
  const { data: stale } = await supabase.rpc("stale_syncs", { max_age: opts.maxAge ?? "10 minutes" });
  let added = 0;
  const list = ((stale ?? []) as { user_id: string; source: string; external_username: string }[]).filter(
    (s) => (!opts.onlyUserId || s.user_id === opts.onlyUserId) && (!opts.onlySource || s.source === opts.onlySource),
  );
  if (!list.length) return 0;
  // Items are stored through the secret-gated function, never by the browser-callable one,
  // so nobody can post made-up activity under their own name.
  const svc = secretClient();
  if (!svc) return 0;

  await Promise.allSettled(
    list.map(async (s) => {
      const provider = getProvider(s.source);
      if (!provider || !allowViewerRead(s.source)) return;
      let recent: PriorItem[] = [];
      if (provider.wantsContext) {
        const { data } = await supabase.rpc("play_context", { p_secret: null, target: s.user_id, p_source: s.source });
        if (Array.isArray(data)) recent = data as PriorItem[];
      }
      let secret: string | undefined;
      if (provider.needsSecret) {
        const cron = process.env.CRON_SECRET;
        const { data } = cron ? await supabase.rpc("get_connection_secret", { p_secret: cron, p_user: s.user_id, p_source: s.source }) : { data: null };
        if (typeof data !== "string" || !data) return;
        secret = data;
      }
      const events = await provider.fetchEvents(s.external_username, { recent, secret });
      const { data: n, error } = await svc.db.rpc("cron_ingest", {
        p_secret: svc.secret,
        target: s.user_id,
        p_source: s.source,
        rows: events.map((e) => ({
          external_id: e.externalId,
          kind: e.kind,
          title: e.title,
          detail: e.detail ?? null,
          payload: e.payload,
          occurred_at: e.occurredAt,
        })),
      });
      if (error) throw error;
      if (typeof n === "number") added += n;
    }),
  );
  return added;
}
