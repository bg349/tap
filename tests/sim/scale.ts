/**
 * What happens to the background sync as Tap grows. Fake people, fake services, fake clock: nothing real is called.
 *   npx tsx tests/sim/scale.ts            (16 / 100 / 1000 people, steady state, then an outage)
 * "after SQL" = pending-sql/run_this_once.sql installed (slow apps only due every 10 minutes).
 */
import { RateLimitedError, noteTrouble, coolingDownMs } from "../../src/lib/providers/polite";
import { runSync, newSyncState, type Due, type SyncDb, type IngestRow } from "../../src/lib/sync/run";

let T = Date.UTC(2026, 11, 24, 12, 0, 0);
Date.now = () => T;
const MIN = 60_000;

const MIX: [string, number][] = [["chesscom", 0.5], ["lichess", 0.2], ["steam", 0.25], ["letterboxd", 0.3], ["duolingo", 0.25], ["listenbrainz", 0.15], ["roblox", 0.15], ["xbox", 0.1], ["spotify", 0.05]];
const SLOW = new Set(["duolingo", "letterboxd", "youtube", "bluesky", "mastodon"]);
/** What each service lets Tap read per minute before it pushes back (reads, not requests). */
const LIMIT: Record<string, number> = { xbox: 6, steam: 34 };

interface Conn extends Due { last: number; okAt: number; nextAttempt: number }
function rng(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }

async function simulate(people: number, afterSql: boolean, outage?: { source: string; from: number; to: number }, minutes = 40) {
  const r = rng(people * 7 + (afterSql ? 1 : 0));
  const conns: Conn[] = [];
  for (let u = 0; u < people; u++) for (const [s, p] of MIX) if (r() < p) conns.push({ user_id: `u${u}`, source: s, external_username: `n${u}`, last: 0, okAt: T, nextAttempt: 0 });
  const requests: Record<string, number> = {};
  let failedMarks = 0, minuteReads: Record<string, number> = {};
  const state = newSyncState();
  const T0 = T;
  const age: Record<string, number[]> = {};
  for (let m = 0; m < minutes; m++) {
    minuteReads = {};
    const runStart = T;
    const db: SyncDb = {
      async due(limit) {
        return conns.filter((c) => (c.last === 0 || c.last < T - (afterSql && SLOW.has(c.source) ? 10 * MIN : 50_000)) && c.nextAttempt <= T)
          .sort((a, b) => a.last - b.last).slice(0, Math.min(limit, 60)).map(({ user_id, source, external_username }) => ({ user_id, source, external_username }));
      },
      async ingest(d, rows: IngestRow[]) { const c = conns.find((x) => x.user_id === d.user_id && x.source === d.source)!; c.last = T; c.nextAttempt = 0; if (rows.length) c.okAt = T; return rows.length && r() < 0.05 ? 1 : 0; },
      async markFailed(d) { failedMarks++; const c = conns.find((x) => x.user_id === d.user_id && x.source === d.source)!; c.nextAttempt = T + 5 * MIN; },
      async blocked() { return false; },
      async block() {},
    };
    await runSync({
      db, state, now: () => T, config: process.env.OLD ? { maxBatches: 1, perRunCap: {}, quietAfterMs: Infinity } : undefined, sleep: async () => { T += 15; },
      read: async (d) => {
        T += 40; // about 300 ms per read shared between 8 workers
        const down = outage && d.source === outage.source && m >= outage.from && m < outage.to;
        requests[d.source] = (requests[d.source] ?? 0) + 1;
        minuteReads[d.source] = (minuteReads[d.source] ?? 0) + 1;
        if (down) { const ms = noteTrouble(d.source); throw new RateLimitedError(`${d.source} returned 503`, ms || undefined); }
        if ((minuteReads[d.source] ?? 0) > (LIMIT[d.source] ?? Infinity)) { const ms = noteTrouble(d.source, 60_000); throw new RateLimitedError(`${d.source} returned 429`, ms); }
        // chess.com and Lichess answer one at a time: past the cap the run would simply run out of time
        return [{ external_id: `${d.user_id}${T}`, kind: "k", title: "t", detail: null, payload: {}, occurred_at: new Date(T).toISOString() }];
      },
    });
    for (const c of conns) { (age[c.source] ??= []); if (m >= 20) age[c.source].push((runStart + MIN - c.okAt) / 1000); }
    T = Math.max(T, runStart) ; T = runStart + MIN;
  }
  void T0;
  const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };
  const rows = Object.keys(age).map((s) => ({ app: s, accounts: conns.filter((c) => c.source === s).length, "median age": `${Math.round(pct(age[s], 0.5))}s`, p95: `${Math.round(pct(age[s], 0.95))}s`, "reads/min": +(requests[s] / minutes).toFixed(1) }));
  return { rows, failedMarks, total: conns.length };
}

(async () => {
  for (const afterSql of [false, true]) {
    for (const n of [16, 100, 1000]) {
      const res = await simulate(n, afterSql);
      console.log(`\n== ${n} people, ${res.total} links, ${afterSql ? "after SQL" : "database as today"} (age = how old an app's newest successful read is; minutes 20-40)`);
      console.table(res.rows);
      console.log("accounts wrongly backed off:", res.failedMarks);
    }
  }
  const out = await simulate(100, true, { source: "duolingo", from: 22, to: 34 });
  console.log("\n== 100 people, Duolingo down for 12 minutes: accounts backed off =", out.failedMarks);
  console.table(out.rows.filter((x) => x.app !== "duolingo"));
  void coolingDownMs;
})();
