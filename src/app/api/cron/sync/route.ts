import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getProvider } from "@/lib/providers/registry";
import type { PriorItem } from "@/lib/providers/types";
import { newSyncState, runSync, type Due, type SyncDb } from "@/lib/sync/run";

export const maxDuration = 60;

const PER_ACCOUNT_MS = 8000;
/** Per server instance, kept between minutes while the instance stays warm. */
const state = newSyncState();
/** Set once the database says the shared pause functions don't exist yet (pending SQL), so we stop asking every minute. Re-checked every 30 minutes. */
let coolDownMissingUntil = 0;
const COOL_DOWN_RECHECK_MS = 30 * 60_000;

/**
 * Background refresh of linked accounts, so friends' activity updates even when
 * nobody has Tap open. Called every minute by Supabase pg_cron (and daily by
 * Vercel Cron as a safety net). Bearer-protected with CRON_SECRET. The database
 * decides which accounts are due (stale, not paused, not backing off) and dedupes
 * events; the scheduling rules (pausing a struggling app, taking turns, parking) are in src/lib/sync/run.ts.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "not configured" }, { status: 500 });
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const missing = (e: { code?: string; message?: string }) => /Could not find the function|PGRST202/i.test(`${e.code ?? ""} ${e.message ?? ""}`);

  const db: SyncDb = {
    async due(limit) {
      const { data, error } = await sb.rpc("cron_due_syncs", { p_secret: secret, p_max_age: "50 seconds", p_limit: limit });
      if (error) throw new Error(error.message);
      return (data ?? []) as Due[];
    },
    async ingest(d, rows) {
      const { data: n, error } = await sb.rpc("cron_ingest", { p_secret: secret, target: d.user_id, p_source: d.source, rows });
      if (error) throw error;
      return typeof n === "number" ? n : 0;
    },
    async markFailed(d) {
      await sb.rpc("cron_mark_failed", { p_secret: secret, target: d.user_id, p_source: d.source });
    },
    async blocked(source) {
      if (Date.now() < coolDownMissingUntil) return false;
      const { data: b, error } = await sb.rpc("provider_blocked", { p_secret: secret, p_source: source });
      if (error && missing(error)) coolDownMissingUntil = Date.now() + COOL_DOWN_RECHECK_MS;
      return b === true;
    },
    async block(source, seconds) {
      if (Date.now() < coolDownMissingUntil) return;
      const { error } = await sb.rpc("provider_block", { p_secret: secret, p_source: source, p_seconds: seconds });
      if (error && missing(error)) coolDownMissingUntil = Date.now() + COOL_DOWN_RECHECK_MS;
    },
  };

  const stats = await runSync({
    db,
    state,
    log: (...a) => console.error(...a),
    async read(d) {
      const provider = getProvider(d.source);
      if (!provider) return null;
      let recent: PriorItem[] = [];
      if (provider.wantsContext) {
        const { data: ctx } = await sb.rpc("play_context", { p_secret: secret, target: d.user_id, p_source: d.source });
        if (Array.isArray(ctx)) recent = ctx as PriorItem[];
      }
      let keyValue: string | undefined;
      if (provider.needsSecret) {
        const { data: k } = await sb.rpc("get_connection_secret", { p_secret: secret, p_user: d.user_id, p_source: d.source });
        if (typeof k !== "string" || !k) throw new Error("no stored key");
        keyValue = k;
      }
      const events = await Promise.race([
        provider.fetchEvents(d.external_username, { recent, secret: keyValue }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), PER_ACCOUNT_MS)),
      ]);
      return events.map((ev) => ({
        external_id: ev.externalId,
        kind: ev.kind,
        title: ev.title,
        detail: ev.detail ?? null,
        payload: ev.payload,
        occurred_at: ev.occurredAt,
      }));
    },
  }).catch((e) => {
    console.error("sync could not list due accounts", e instanceof Error ? e.message : e);
    return null;
  });
  if (!stats) return NextResponse.json({ error: "could not list due accounts" }, { status: 500 });
  console.log("sync", JSON.stringify(stats));
  return NextResponse.json(stats);
}
