import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getProvider } from "@/lib/providers/registry";
import type { PriorItem } from "@/lib/providers/types";

export const maxDuration = 60;

const BATCH = 60; // the database caps a call at 60
const CONCURRENCY = 8;
const PER_ACCOUNT_MS = 8000;
/** Stop starting new accounts after this, so the 60 second function limit never cuts a run off half way. */
const DEADLINE_MS = 42_000;

/** Apps whose data changes slowly: in the background they are read at most this often (also enforced in SQL once pending-sql/linked_apps_sync.sql is run). Kept per server instance. */
const SLOW_SOURCES = new Set(["duolingo", "letterboxd", "hackernews", "codeforces", "anilist", "github", "reddit", "youtube", "bluesky", "mastodon", "hevy"]);
const SLOW_MS = 10 * 60_000;
const lastRan = new Map<string, number>();
/** Set once the database says the shared cool-down functions don't exist yet (pending SQL), so we stop asking every minute. Re-checked every 30 minutes. */
let coolDownMissingUntil = 0;
const COOL_DOWN_RECHECK_MS = 30 * 60_000;
const localBlock = new Map<string, number>();

interface Due {
  user_id: string;
  source: string;
  external_username: string;
}

/**
 * Background refresh of linked accounts, so friends' activity updates even when
 * nobody has Tap open. Called every minute by Supabase pg_cron (and daily by
 * Vercel Cron as a safety net). Bearer-protected with CRON_SECRET. The database
 * decides which accounts are due (stale, not paused, not backing off), dedupes
 * events, and records failures with exponential backoff.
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
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await db.rpc("cron_due_syncs", { p_secret: secret, p_max_age: "50 seconds", p_limit: BATCH });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const due = (data ?? []) as Due[];

  const started = Date.now();
  // Shared "cool down" per service (needs pending-sql/linked_apps_sync.sql; without it every call below quietly answers "not blocked").
  const blockedCache = new Map<string, boolean>();
  async function isBlocked(source: string) {
    if (!blockedCache.has(source)) {
      if (Date.now() < coolDownMissingUntil) {
        blockedCache.set(source, (localBlock.get(source) ?? 0) > Date.now());
      } else {
        const { data: b, error: be } = await db.rpc("provider_blocked", { p_secret: secret, p_source: source });
        if (be && /Could not find the function|PGRST202/i.test(`${be.code ?? ""} ${be.message ?? ""}`)) coolDownMissingUntil = Date.now() + COOL_DOWN_RECHECK_MS;
        blockedCache.set(source, b === true || (localBlock.get(source) ?? 0) > Date.now());
      }
    }
    return blockedCache.get(source) === true;
  }
  const stats = { due: due.length, ok: 0, failed: 0, skipped: 0, newItems: 0 };
  const queue = [...due];
  async function worker() {
    for (let d = queue.shift(); d; d = queue.shift()) {
      if (Date.now() - started > DEADLINE_MS) break; // the rest stay due and go first next minute
      try {
        const provider = getProvider(d.source);
        if (!provider) {
          // A switched-off app (e.g. Last.fm) must not stay at the front of the queue and crowd out live ones every minute.
          await db.rpc("cron_ingest", { p_secret: secret, target: d.user_id, p_source: d.source, rows: [] });
          stats.skipped++;
          continue;
        }
        if (await isBlocked(d.source)) { stats.skipped++; continue; } // service said "slow down": leave the account due, no failure recorded
        if (SLOW_SOURCES.has(d.source)) {
          const key = `${d.user_id}:${d.source}`;
          if (Date.now() - (lastRan.get(key) ?? 0) < SLOW_MS) { stats.skipped++; continue; }
          lastRan.set(key, Date.now());
          if (lastRan.size > 5000) lastRan.delete(lastRan.keys().next().value as string);
        }
        let recent: PriorItem[] = [];
        if (provider.wantsContext) {
          const { data: ctx } = await db.rpc("play_context", { p_secret: secret, target: d.user_id, p_source: d.source });
          if (Array.isArray(ctx)) recent = ctx as PriorItem[];
        }
        let keyValue: string | undefined;
        if (provider.needsSecret) {
          const { data: k } = await db.rpc("get_connection_secret", { p_secret: secret, p_user: d.user_id, p_source: d.source });
          if (typeof k !== "string" || !k) throw new Error("no stored key");
          keyValue = k;
        }
        const events = await Promise.race([
          provider.fetchEvents(d.external_username, { recent, secret: keyValue }),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), PER_ACCOUNT_MS)),
        ]);
        const { data: n, error: e } = await db.rpc("cron_ingest", {
          p_secret: secret,
          target: d.user_id,
          p_source: d.source,
          rows: events.slice(0, 60).map((ev) => ({
            external_id: ev.externalId,
            kind: ev.kind,
            title: ev.title,
            detail: ev.detail ?? null,
            payload: ev.payload,
            occurred_at: ev.occurredAt,
          })),
        });
        if (e) throw e;
        stats.ok++;
        stats.newItems += typeof n === "number" ? n : 0;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("sync failed", d.source, msg);
        stats.failed++;
        if (/rate limit|limit exceeded|429/i.test(msg)) {
          // Tell every server instance to back off this service for two minutes, and don't count it against the user.
          blockedCache.set(d.source, true);
          localBlock.set(d.source, Date.now() + 120_000);
          if (Date.now() >= coolDownMissingUntil) await db.rpc("provider_block", { p_secret: secret, p_source: d.source, p_seconds: 120 });
          continue;
        }
        // Live music must keep retrying every minute, not back off for hours.
        if (d.source !== "lastfm") await db.rpc("cron_mark_failed", { p_secret: secret, target: d.user_id, p_source: d.source });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, due.length) }, worker));
  console.log("sync", JSON.stringify(stats));
  return NextResponse.json(stats);
}
