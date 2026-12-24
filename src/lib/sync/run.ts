import { coolingDownMs, noteTrouble, RateLimitedError } from "@/lib/providers/polite";

/**
 * The background refresh of linked accounts, kept apart from the web route so it can be run against fakes.
 * Rules, in short:
 *  - one app having trouble never holds up the others: apps are worked through in turns, each app has its own
 *    cap on simultaneous requests, and an app that keeps failing is paused for everyone (Retry-After honoured);
 *  - a service being busy or down is never recorded as a problem with a person's account, and never produces
 *    an event (nothing is "not playing" because a service did not answer);
 *  - accounts of a paused or slow app are "parked" (marked as looked at) so they do not fill every batch
 *    and starve the apps that are working;
 *  - when more accounts are due than one run can read, accounts that have been quiet for a while go less often.
 */

export interface Due { user_id: string; source: string; external_username: string }
export interface IngestRow { external_id: string; kind: string; title: string; detail: string | null; payload: Record<string, unknown>; occurred_at: string }

export interface SyncDb {
  /** The database's next batch of due accounts, oldest first (it never returns more than 60). */
  due(limit: number): Promise<Due[]>;
  /** Store events; with no rows it only records "looked at". Resolves to the number of new items. */
  ingest(d: Due, rows: IngestRow[]): Promise<number>;
  markFailed(d: Due): Promise<void>;
  /** Shared pause for a whole service (only after pending SQL; may always say false). */
  blocked(source: string): Promise<boolean>;
  block(source: string, seconds: number): Promise<void>;
}

export interface SyncState {
  /** When each account was last read, per server instance (key user:source). */
  lastRan: Map<string, number>;
  /** Since when each account has had nothing new. */
  quietSince: Map<string, number>;
  /** In a row, how many runs this account failed while its service was NOT paused (an account that always times out is its own problem). */
  busyStreak: Map<string, number>;
}
export const newSyncState = (): SyncState => ({ lastRan: new Map(), quietSince: new Map(), busyStreak: new Map() });
/** After this many such runs in a row the account is backed off like any other failing account. */
const OWN_TROUBLE_AFTER = 6;

export interface SyncConfig {
  batch: number;
  concurrency: number;
  perServiceConcurrency: number;
  /** Stop starting accounts after this many ms. */
  deadlineMs: number;
  /** Only start another batch while less than this has passed. */
  moreBatchesBeforeMs: number;
  maxBatches: number;
  /** Apps that change slowly and are read at most this often. */
  slowSources: ReadonlySet<string>;
  slowMs: number;
  /** When there is a backlog, accounts quiet for quietAfterMs are read at most every quietEveryMs. */
  quietAfterMs: number;
  quietEveryMs: number;
  /** Most accounts of one app read in a single run, set from what the app's free allowance can bear (the rest are looked at next minute). */
  perRunCap: Readonly<Record<string, number>>;
}
export const DEFAULT_CONFIG: SyncConfig = {
  batch: 60,
  concurrency: 8,
  perServiceConcurrency: 3,
  deadlineMs: 42_000,
  moreBatchesBeforeMs: 18_000,
  maxBatches: 6,
  slowSources: new Set(["duolingo", "letterboxd", "hackernews", "codeforces", "anilist", "github", "reddit", "youtube", "bluesky", "mastodon", "hevy"]),
  slowMs: 10 * 60_000,
  quietAfterMs: 30 * 60_000,
  quietEveryMs: 5 * 60_000,
  // OpenXBL free tier: 60 requests per 5 minutes, about 2 per account. Steam: 100,000 calls a day, about 2-3 per account.
  // chess.com and Lichess are read one request at a time with a pause between, which fits about this many accounts in a run.
  perRunCap: { xbox: 5, steam: 25, lichess: 40, chesscom: 100 },
};

export interface SyncStats { due: number; ok: number; failed: number; busy: number; skipped: number; parked: number; newItems: number; batches: number; paused: string[] }

/** Is this a service in trouble (rate limit, outage, timeout) rather than a problem with the account? */
export function classify(err: unknown): { busy: boolean; retryAfterMs?: number } {
  if (err instanceof RateLimitedError) return { busy: true, retryAfterMs: err.retryAfterMs };
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  if (/^Error timeout$|TimeoutError|AbortError|fetch failed|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up|rate limit|limit exceeded|returned (429|5\d\d)| (429|5\d\d)$/i.test(msg)) return { busy: true };
  return { busy: false };
}

export async function runSync(opts: {
  db: SyncDb;
  /** Reads one account and returns its events. Throws when the service can't be read. null = this app is not switched on. */
  read: (d: Due) => Promise<IngestRow[] | null>;
  state: SyncState;
  config?: Partial<SyncConfig>;
  now?: () => number;
  /** Used by tests to wait without real time. */
  sleep?: (ms: number) => Promise<void>;
  log?: (...a: unknown[]) => void;
}): Promise<SyncStats> {
  const cfg = { ...DEFAULT_CONFIG, ...opts.config };
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const { db, state } = opts;
  const started = now();
  const stats: SyncStats = { due: 0, ok: 0, failed: 0, busy: 0, skipped: 0, parked: 0, newItems: 0, batches: 0, paused: [] };
  const seen = new Set<string>();
  const dbBlocked = new Map<string, boolean>();
  const announced = new Set<string>();
  const readThisRun = new Map<string, number>();

  async function isPaused(source: string) {
    if (coolingDownMs(sharedKey(source)) > 0) return true;
    if (!dbBlocked.has(source)) dbBlocked.set(source, await db.blocked(source).catch(() => false));
    return dbBlocked.get(source) === true;
  }
  async function park(d: Due) {
    try { await db.ingest(d, []); stats.parked++; } catch { /* it just stays due */ }
  }
  async function announce(source: string, pauseMs: number) {
    if (pauseMs <= 0 || announced.has(source)) return;
    announced.add(source);
    stats.paused.push(source);
    await db.block(source, Math.min(900, Math.max(10, Math.ceil(pauseMs / 1000)))).catch(() => {});
  }

  async function one(d: Due, backlog: boolean) {
    const key = `${d.user_id}:${d.source}`;
    if (await isPaused(d.source)) { stats.skipped++; await park(d); return; } // service said "slow down": no failure recorded
    const t = now();
    const last = state.lastRan.get(key) ?? 0;
    if (cfg.slowSources.has(d.source) && t - last < cfg.slowMs) { stats.skipped++; await park(d); return; }
    const quiet = state.quietSince.get(key);
    if (backlog && quiet !== undefined && t - quiet > cfg.quietAfterMs && t - last < cfg.quietEveryMs) { stats.skipped++; await park(d); return; }
    const cap = cfg.perRunCap[d.source];
    if (cap !== undefined && (readThisRun.get(d.source) ?? 0) >= cap) { stats.skipped++; await park(d); return; }
    readThisRun.set(d.source, (readThisRun.get(d.source) ?? 0) + 1);
    state.lastRan.set(key, t);
    if (state.lastRan.size > 20000) state.lastRan.delete(state.lastRan.keys().next().value as string);
    try {
      const rows = await opts.read(d);
      if (rows === null) {
        // A switched-off app must not stay at the front of the queue and crowd out live ones every minute.
        await db.ingest(d, []);
        stats.skipped++;
        return;
      }
      const n = await db.ingest(d, rows.slice(0, 60));
      stats.ok++;
      stats.newItems += n;
      state.busyStreak.delete(key);
      if (n > 0) state.quietSince.delete(key);
      else if (!state.quietSince.has(key)) state.quietSince.set(key, t);
      if (state.quietSince.size > 20000) state.quietSince.delete(state.quietSince.keys().next().value as string);
    } catch (err) {
      const c = classify(err);
      const msg = err instanceof Error ? err.message : String(err);
      if (c.busy) {
        // The service is struggling, not this person: no failure on the account, retry when the service has recovered.
        let pause = c.retryAfterMs ?? 0;
        if (!(err instanceof RateLimitedError)) pause = noteTrouble(sharedKey(d.source)); // our own timeout or an old-style error: count it toward pausing the service
        pause = Math.max(pause, coolingDownMs(sharedKey(d.source)));
        state.lastRan.delete(key);
        stats.busy++;
        if (pause <= 0) {
          const streak = (state.busyStreak.get(key) ?? 0) + 1;
          state.busyStreak.set(key, streak);
          if (state.busyStreak.size > 20000) state.busyStreak.delete(state.busyStreak.keys().next().value as string);
          if (streak >= OWN_TROUBLE_AFTER) {
            state.busyStreak.delete(key);
            stats.failed++;
            if (d.source !== "lastfm") await db.markFailed(d).catch(() => {});
            return;
          }
        }
        opts.log?.("sync busy", d.source, msg, `pause ${Math.round(pause / 1000)}s`);
        await announce(d.source, pause);
        return;
      }
      opts.log?.("sync failed", d.source, msg);
      stats.failed++;
      // Live music must keep retrying every minute, not back off for hours.
      if (d.source !== "lastfm") await db.markFailed(d).catch(() => {});
    }
  }

  async function process(batch: Due[], backlog: boolean) {
    // Take turns between apps so one app's slow answers can't use up every worker.
    const bySource = new Map<string, Due[]>();
    for (const d of batch) (bySource.get(d.source) ?? bySource.set(d.source, []).get(d.source)!).push(d);
    const queues = [...bySource.values()];
    const active = new Map<string, number>();
    const pick = (): Due | null | "wait" => {
      let waiting = false;
      for (let i = 0; i < queues.length; i++) {
        const q = queues[i];
        if (!q.length) continue;
        if ((active.get(q[0].source) ?? 0) >= cfg.perServiceConcurrency) { waiting = true; continue; }
        const d = q.shift()!;
        // rotate: this app goes to the back of the line
        queues.push(queues.splice(i, 1)[0]);
        return d;
      }
      return waiting ? "wait" : null;
    };
    async function worker() {
      for (;;) {
        if (now() - started > cfg.deadlineMs) return; // the rest stay due and go first next minute
        const d = pick();
        if (d === null) return;
        if (d === "wait") { await sleep(15); continue; }
        active.set(d.source, (active.get(d.source) ?? 0) + 1);
        try { await one(d, backlog); } finally { active.set(d.source, (active.get(d.source) ?? 1) - 1); }
      }
    }
    await Promise.all(Array.from({ length: Math.min(cfg.concurrency, batch.length) }, worker));
  }

  for (let b = 0; b < cfg.maxBatches; b++) {
    if (b > 0 && now() - started > cfg.moreBatchesBeforeMs) break;
    // A failure listing the first batch is an error for the caller; later on it just ends the run.
    const got = b === 0 ? await db.due(cfg.batch) : await db.due(cfg.batch).catch(() => [] as Due[]);
    const fresh = got.filter((d) => !seen.has(`${d.user_id}:${d.source}`));
    for (const d of fresh) seen.add(`${d.user_id}:${d.source}`);
    if (!fresh.length) break;
    stats.batches++;
    stats.due += fresh.length;
    // A backlog = more due than one run is likely to get through (a third full batch, or a slow run), not merely a full first batch.
    await process(fresh, got.length >= cfg.batch && (b >= 2 || now() - started > cfg.moreBatchesBeforeMs / 2));
    if (got.length < cfg.batch) break;
  }
  return stats;
}

/** chess.com's pause is kept under its own name by the polite client. */
const sharedKey = (s: string) => (s === "chesscom" ? "chess.com" : s);

const viewerWindow = new Map<string, { from: number; n: number }>();
/**
 * Opening the app also refreshes the owner's own accounts. For apps with a small free allowance (Xbox, Steam) those
 * reads share the same per-minute budget as the background run (per server instance), so a crowd opening the app at
 * once cannot use it up; the background run reads the accounts that were skipped.
 */
export function allowViewerRead(source: string, now = Date.now()): boolean {
  const cap = DEFAULT_CONFIG.perRunCap[source];
  if (cap === undefined) return true;
  const w = viewerWindow.get(source);
  if (!w || now - w.from >= 60_000) { viewerWindow.set(source, { from: now, n: 1 }); return true; }
  if (w.n >= cap) return false;
  w.n++;
  return true;
}
