import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { coolingDownMs, markBlocked, noteSuccess, noteTrouble, parseRetryAfter, RateLimitedError, upstreamFetch } from "../src/lib/providers/polite";
import { runSync, newSyncState, classify, type Due, type SyncDb, type IngestRow } from "../src/lib/sync/run";

function serve(handler: (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, n: number) => void) {
  let n = 0;
  const server = createServer((req, res) => handler(req, res, ++n));
  return new Promise<{ base: string; count: () => number; close: () => void }>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, count: () => n, close: () => server.close() })),
  );
}

test("Retry-After is read as seconds or as a date", () => {
  assert.equal(parseRetryAfter("30"), 30_000);
  assert.equal(parseRetryAfter("0"), 0);
  assert.equal(parseRetryAfter(null), undefined);
  assert.equal(parseRetryAfter("nonsense"), undefined);
  assert.equal(parseRetryAfter(new Date(1_000_000 + 45_000).toUTCString(), 1_000_000), 45_000);
});

test("a 429 pauses only that service, for as long as it asked, and nothing is sent meanwhile", async () => {
  const s = await serve((_q, res) => { res.writeHead(429, { "Retry-After": "40" }); res.end("slow"); });
  await assert.rejects(upstreamFetch("u-a", `${s.base}/x`), (e: unknown) => e instanceof RateLimitedError && (e.retryAfterMs ?? 0) >= 40_000 && (e.retryAfterMs ?? 0) <= 44_100);
  const hits = s.count();
  await assert.rejects(upstreamFetch("u-a", `${s.base}/y`), RateLimitedError);
  assert.equal(s.count(), hits);
  assert.ok(coolingDownMs("u-a") > 35_000);
  assert.equal(coolingDownMs("u-b"), 0, "another service is untouched");
  s.close();
});

test("a lone 503 or timeout is not enough to pause a service; three in a row are; a success resets", async () => {
  let mode: "ok" | "503" = "503";
  const s = await serve((_q, res) => { res.writeHead(mode === "ok" ? 200 : 503); res.end("x"); });
  for (let i = 0; i < 2; i++) await assert.rejects(upstreamFetch("u-c", `${s.base}/`), RateLimitedError);
  assert.equal(coolingDownMs("u-c"), 0);
  mode = "ok";
  assert.equal((await upstreamFetch("u-c", `${s.base}/`)).status, 200);
  mode = "503";
  for (let i = 0; i < 2; i++) await assert.rejects(upstreamFetch("u-c", `${s.base}/`), RateLimitedError);
  assert.equal(coolingDownMs("u-c"), 0, "the success reset the count");
  await assert.rejects(upstreamFetch("u-c", `${s.base}/`), RateLimitedError);
  const ms = coolingDownMs("u-c");
  assert.ok(ms >= 20_000 && ms <= 40_000, `first pause about 30s, got ${ms}`);
  s.close();
});

test("4xx answers other than 429 are the caller's to read", async () => {
  const s = await serve((_q, res) => { res.writeHead(404); res.end("no"); });
  assert.equal((await upstreamFetch("u-d", `${s.base}/`)).status, 404);
  assert.equal(coolingDownMs("u-d"), 0);
  s.close();
});

test("pauses grow while a service keeps failing and are spread, not identical", () => {
  const a: number[] = [];
  for (let k = 0; k < 4; k++) { for (let i = 0; i < 3; i++) a.push(noteTrouble("u-e", undefined, () => 0.5)); }
  const opened = a.filter((x) => x > 0);
  assert.deepEqual(opened, [30_000, 60_000, 120_000, 240_000]);
  const lo = noteTrouble("u-f1", 60_000, () => 0), hi = noteTrouble("u-f2", 60_000, () => 1);
  assert.equal(lo, 60_000);
  assert.equal(hi, 66_000);
  noteSuccess("u-e");
});

test("errors are sorted into 'service busy' and 'something about the account'", () => {
  assert.equal(classify(new RateLimitedError("x", 5)).busy, true);
  assert.equal(classify(new Error("timeout")).busy, true);
  assert.equal(classify(new Error("Duolingo returned 503")).busy, true);
  assert.equal(classify(new Error("fetch failed")).busy, true);
  assert.equal(classify(new Error("no stored key")).busy, false);
  assert.equal(classify(new Error("Letterboxd 404")).busy, false);
});

// ---------- the scheduler against fakes ----------

interface Conn extends Due { last: number; nextAttempt: number }
function fakeDb(conns: Conn[], now: () => number, opts: { slowAfterSql?: boolean } = {}) {
  const calls = { failed: 0, ingestRows: 0, touched: 0, blocks: [] as string[] };
  const slow = new Set(["duolingo", "letterboxd", "youtube", "bluesky", "mastodon"]);
  const db: SyncDb = {
    async due(limit) {
      const t = now();
      return conns
        .filter((c) => (c.last === 0 || c.last < t - (opts.slowAfterSql && slow.has(c.source) ? 600_000 : 50_000)) && c.nextAttempt <= t)
        .sort((a, b) => a.last - b.last)
        .slice(0, Math.min(limit, 60))
        .map(({ user_id, source, external_username }) => ({ user_id, source, external_username }));
    },
    async ingest(d, rows: IngestRow[]) {
      const c = conns.find((x) => x.user_id === d.user_id && x.source === d.source)!;
      c.last = now(); c.nextAttempt = 0;
      if (rows.length) calls.ingestRows += rows.length; else calls.touched++;
      return rows.length;
    },
    async markFailed(d) {
      calls.failed++;
      const c = conns.find((x) => x.user_id === d.user_id && x.source === d.source)!;
      c.nextAttempt = now() + 300_000;
    },
    async blocked() { return false; },
    async block(source) { calls.blocks.push(source); },
  };
  return { db, calls };
}
const mk = (n: number, source: string, base = 0): Conn[] => Array.from({ length: n }, (_, i) => ({ user_id: `u${base + i}`, source, external_username: `n${base + i}`, last: 0, nextAttempt: 0 }));
const noSleep = async () => {};
const row = (id: string): IngestRow => ({ external_id: id, kind: "k", title: "t", detail: null, payload: {}, occurred_at: new Date(Date.now()).toISOString() });

test("an app that is down never delays the others, never counts against anyone's account, and produces no activity", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 10_000_000 });
  const conns = [...mk(150, "duolingo"), ...mk(10, "chesscom", 1000), ...mk(10, "steam", 2000)];
  const { db, calls } = fakeDb(conns, () => Date.now());
  const reads: Record<string, number> = {};
  const stats = await runSync({
    db, state: newSyncState(), sleep: noSleep, now: () => Date.now(),
    read: async (d) => {
      reads[d.source] = (reads[d.source] ?? 0) + 1;
      if (d.source === "duolingo") { const ms = noteTrouble("duolingo"); throw new RateLimitedError("duolingo returned 503", ms || undefined); } // what upstreamFetch does
      return [row(`${d.user_id}`)];
    },
  });
  assert.equal(calls.failed, 0, "no account was marked failed");
  assert.equal(stats.failed, 0);
  assert.equal(conns.filter((c) => c.source !== "duolingo" && c.last > 0).length, 20, "every chess.com and Steam account was read");
  assert.equal(calls.ingestRows, 20, "events came only from apps that answered");
  assert.ok(stats.busy >= 1 && stats.busy < 20, `only a handful of calls were wasted on the broken app (${stats.busy})`);
  assert.ok(stats.skipped >= 130, "the rest of the broken app's accounts were set aside without calling it");
});

test("an unreachable app's accounts do not fill every batch and starve working apps", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 20_000_000 });
  markBlocked("starve", 5 * 60_000);
  // 300 accounts of a paused app are the oldest; 30 working accounts are newer.
  const conns = [...mk(300, "starve").map((c) => ({ ...c, last: 1 })), ...mk(30, "steam", 5000).map((c) => ({ ...c, last: 2 }))];
  const { db } = fakeDb(conns, () => Date.now());
  await runSync({ db, state: newSyncState(), sleep: noSleep, now: () => Date.now(), read: async (d) => [row(d.user_id)] });
  assert.equal(conns.filter((c) => c.source === "steam" && c.last > 1_000_000).length, 30);
});

test("a person whose profile is gone is backed off; a switched-off app is parked", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 30_000_000 });
  const conns = [...mk(2, "letterboxd"), ...mk(1, "lastfm", 50)];
  const { db, calls } = fakeDb(conns, () => Date.now());
  await runSync({ db, state: newSyncState(), sleep: noSleep, now: () => Date.now(), read: async (d) => { if (d.source === "lastfm") return null; if (d.user_id === "u0") throw new Error("Letterboxd not found"); return []; } });
  assert.equal(calls.failed, 1);
  assert.ok(conns.find((c) => c.source === "lastfm")!.last > 0);
});

test("one account that always times out while its service is fine is eventually backed off like any failing account", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 40_000_000 });
  const conns = [...mk(1, "roblox"), ...mk(1, "roblox", 9)];
  const { db, calls } = fakeDb(conns, () => Date.now());
  const state = newSyncState();
  for (let i = 0; i < 6; i++) {
    await runSync({ db, state, sleep: noSleep, now: () => Date.now(), read: async (d) => { if (d.user_id !== "u0") { noteSuccess("roblox"); return []; } throw new Error("timeout"); } });
    for (const c of conns) c.last = 0; // due again next minute
    t.mock.timers.setTime(Date.now() + 61_000);
  }
  assert.equal(calls.failed, 1, "only the account that keeps timing out, and only after several tries");
  assert.equal(coolingDownMs("roblox"), 0, "the service itself was never paused");
});
