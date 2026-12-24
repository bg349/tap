import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { politeGet, RateLimitedError } from "../src/lib/providers/polite";

function serve(handler: (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, n: number) => void) {
  let n = 0;
  const server = createServer((req, res) => handler(req, res, ++n));
  return new Promise<{ base: string; count: () => number; close: () => void }>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, count: () => n, close: () => server.close() })),
  );
}

test("repeat inside the ttl is answered from memory, an older one is revalidated with the ETag", async () => {
  const s = await serve((req, res, n) => {
    if (n > 1 && req.headers["if-none-match"] === '"v1"') { res.writeHead(304); res.end(); return; }
    res.writeHead(200, { ETag: '"v1"', "Content-Type": "application/json" }); res.end('{"a":1}');
  });
  const o = { accept: "application/json", gapMs: 0 };
  const a = await politeGet("t1", `${s.base}/x`, { ...o, ttlMs: 60_000 });
  const b = await politeGet("t1", `${s.base}/x`, { ...o, ttlMs: 60_000 });
  assert.equal(s.count(), 1);
  assert.equal(b.body, a.body);
  const c = await politeGet("t1", `${s.base}/x`, { ...o, ttlMs: 0 });
  assert.equal(s.count(), 2);
  assert.equal(c.body, '{"a":1}');
  s.close();
});

test("a 429 pauses the service and serves the last good answer, or throws when there is none", async () => {
  const s = await serve((_req, res, n) => {
    if (n === 1) { res.writeHead(200); res.end("ok"); return; }
    res.writeHead(429, { "Retry-After": "30" }); res.end("slow down");
  });
  const o = { accept: "text/plain", gapMs: 0 };
  await politeGet("t2", `${s.base}/a`, { ...o, ttlMs: 0 });
  const stale = await politeGet("t2", `${s.base}/a`, { ...o, ttlMs: 0 });
  assert.equal(stale.stale, true);
  assert.equal(stale.body, "ok");
  const hits = s.count();
  await assert.rejects(politeGet("t2", `${s.base}/never-seen`, o), RateLimitedError);
  assert.equal(s.count(), hits, "no request while cooling down");
  s.close();
});

test("requests to one service go one at a time", async () => {
  let open = 0, peak = 0;
  const s = await serve((_req, res) => {
    open++; peak = Math.max(peak, open);
    setTimeout(() => { open--; res.writeHead(200); res.end("x"); }, 30);
  });
  await Promise.all([1, 2, 3].map((i) => politeGet("t3", `${s.base}/${i}`, { accept: "text/plain", gapMs: 0 })));
  assert.equal(peak, 1);
  s.close();
});
