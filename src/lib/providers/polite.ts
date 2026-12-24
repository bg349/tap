
/**
 * A considerate HTTP client for public APIs that ask clients to be gentle (chess.com, Lichess):
 *  - one request at a time per service, with a short gap between them;
 *  - repeats of the same URL inside `ttlMs` are answered from memory, and older ones are sent
 *    with If-None-Match / If-Modified-Since so an unchanged answer costs almost nothing;
 *  - after a 429 the service is left alone for as long as it asked (Retry-After), and the last
 *    good answer is served meanwhile when there is one.
 * State is per server instance, which is enough because the minute-by-minute sync keeps one instance warm.
 */
export const POLITE_UA = "Tap/1.0 (activity sharing app; +https://taplive.app)";

export class RateLimitedError extends Error {
  /** How long the service asked to be left alone (or how long Tap will leave it alone), when known. */
  retryAfterMs?: number;
  constructor(message?: string, retryAfterMs?: number) { super(message); this.retryAfterMs = retryAfterMs; }
}

interface Entry { at: number; status: number; body: string; etag?: string; modified?: string }
interface Host { blockedUntil: number; tail: Promise<unknown>; last: number; fails: number; opens: number }
const newHost = (): Host => ({ blockedUntil: 0, tail: Promise.resolve(), last: 0, fails: 0, opens: 0 });

const cache = new Map<string, Entry>();
const hosts = new Map<string, Host>();
const MAX_ENTRIES = 30;
const MAX_BODY = 2_500_000;

export interface PoliteOptions {
  accept: string;
  /** Answer from memory when the same URL was fetched this recently. */
  ttlMs?: number;
  /** Minimum pause between two requests to this service. */
  gapMs?: number;
  timeoutMs?: number;
  /** Cool-down after a 429 that carries no Retry-After. */
  cooldownMs?: number;
  /** Never answer with an out-of-date copy: when the service is cooling down or failing, throw RateLimitedError instead (used where a stale answer would be read as a fact, e.g. proof checks). */
  noStale?: boolean;
}

/** Milliseconds left of a service's cool-down (0 when it can be called). Shared by the minute-by-minute sync and by proof checks. */
export function coolingDownMs(service: string): number {
  const h = hosts.get(service);
  return h ? Math.max(0, h.blockedUntil - Date.now()) : 0;
}

/** Leave a service alone for a while (used when a lookup outside politeGet found it busy). */
export function markBlocked(service: string, ms: number) {
  const h = hosts.get(service) ?? newHost();
  h.blockedUntil = Math.max(h.blockedUntil, Date.now() + ms);
  hosts.set(service, h);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function politeGet(service: string, url: string, o: PoliteOptions): Promise<{ status: number; body: string; stale: boolean }> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < (o.ttlMs ?? 0)) return { status: hit.status, body: hit.body, stale: false };
  const host = hosts.get(service) ?? newHost();
  hosts.set(service, host);

  const blocked = (): { status: number; body: string; stale: boolean } => {
    if (hit && !o.noStale) return { status: hit.status, body: hit.body, stale: true };
    throw new RateLimitedError(`${service} rate limit (cooling down)`, Math.max(0, host.blockedUntil - Date.now()));
  };
  if (Date.now() < host.blockedUntil) return blocked();

  const run = async () => {
    if (Date.now() < host.blockedUntil) return blocked();
    // Someone ahead of us in the line may just have fetched this very URL.
    const fresh = cache.get(url);
    if (fresh && Date.now() - fresh.at < (o.ttlMs ?? 0)) return { status: fresh.status, body: fresh.body, stale: false };
    const wait = host.last + (o.gapMs ?? 300) - Date.now();
    if (wait > 0) await sleep(wait);
    const headers: Record<string, string> = { Accept: o.accept, "User-Agent": POLITE_UA };
    if (hit?.etag) headers["If-None-Match"] = hit.etag;
    if (hit?.modified) headers["If-Modified-Since"] = hit.modified;
    let res: Response;
    try {
      res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(o.timeoutMs ?? 7000) });
    } catch (e) {
      // Timeout or network failure: the service is in trouble, not the player. Count it toward pausing the service.
      noteTrouble(service);
      if (hit && !o.noStale) return { status: hit.status, body: hit.body, stale: true };
      throw new RateLimitedError(`${service} unreachable (${e instanceof Error ? e.name : "error"})`, Math.max(0, host.blockedUntil - Date.now()));
    } finally {
      host.last = Date.now();
    }
    if (res.status === 304 && hit) {
      hit.at = Date.now();
      return { status: hit.status, body: hit.body, stale: false };
    }
    if (res.status === 429) {
      const ms = noteTrouble(service, parseRetryAfter(res.headers.get("retry-after")) ?? (o.cooldownMs ?? 120_000));
      console.error(`[${service}] 429 rate limit; pausing ${Math.round(ms / 1000)}s`);
      return blocked();
    }
    if (res.status >= 500) {
      noteTrouble(service, parseRetryAfter(res.headers.get("retry-after")));
      if (hit && !o.noStale) return { status: hit.status, body: hit.body, stale: true };
      throw new RateLimitedError(`${service} returned ${res.status}`, Math.max(0, host.blockedUntil - Date.now()));
    }
    noteSuccess(service);
    const body = await res.text();
    if (res.ok && body.length < MAX_BODY) {
      cache.set(url, { at: Date.now(), status: res.status, body, etag: res.headers.get("etag") ?? undefined, modified: res.headers.get("last-modified") ?? undefined });
      while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
    }
    return { status: res.status, body, stale: false };
  };
  const p = host.tail.then(run);
  host.tail = p.catch(() => undefined);
  return p;
}

// ---------- Pausing a struggling service (shared by every app) ----------

/** After this many failures in a row (timeouts, network errors, 5xx) a service is left alone for a while. A 429 or a Retry-After pauses it at once. */
const OPEN_AFTER = 3;
const MAX_PAUSE_MS = 15 * 60_000;

/** "Retry-After" as milliseconds: either a number of seconds or an HTTP date. undefined when absent or unreadable. */
export function parseRetryAfter(v: string | null | undefined, now = Date.now()): number | undefined {
  if (!v) return undefined;
  const n = Number(v);
  if (Number.isFinite(n)) return n >= 0 ? n * 1000 : undefined;
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.max(0, t - now) : undefined;
}

/** A call to the service worked: forget earlier failures. */
export function noteSuccess(service: string) {
  const h = hosts.get(service);
  if (h) { h.fails = 0; h.opens = 0; }
}

/**
 * The service failed or asked for quiet. With `askedMs` (429, Retry-After) it is paused for that long (plus up to 10% so
 * many servers do not return in the same second); without it, only after OPEN_AFTER failures in a row, for 30 s, then 1 min,
 * 2 min ... up to 10 min while it keeps failing. Returns the pause applied in ms (0 = not paused yet).
 */
export function noteTrouble(service: string, askedMs?: number, rnd: () => number = Math.random): number {
  const h = hosts.get(service) ?? newHost();
  hosts.set(service, h);
  h.fails++;
  if (askedMs === undefined && h.fails < OPEN_AFTER) return 0;
  const base = askedMs ?? Math.min(30_000 * 2 ** h.opens, 600_000);
  const ms = Math.min(MAX_PAUSE_MS, Math.round(askedMs !== undefined ? base * (1 + 0.1 * rnd()) : base * (0.8 + 0.4 * rnd())));
  h.opens++;
  h.fails = 0;
  h.blockedUntil = Math.max(h.blockedUntil, Date.now() + ms);
  return ms;
}

/**
 * fetch() for a service's own API. Leaves the service alone while it is paused (throws RateLimitedError without sending
 * anything), and turns a 429, a 5xx, a timeout or a network failure into RateLimitedError after telling the pause logic.
 * Anything else (200, 404, 401 ...) is returned for the caller to read. Never shape these errors into "not found" or "not playing".
 */
export async function upstreamFetch(service: string, url: string, init: RequestInit & { timeoutMs?: number; next?: unknown } = {}): Promise<Response> {
  const left = coolingDownMs(service);
  if (left > 0) throw new RateLimitedError(`${service} rate limit (cooling down)`, left);
  const { timeoutMs, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(url, { ...("next" in rest ? {} : { cache: "no-store" as const }), signal: AbortSignal.timeout(timeoutMs ?? 8000), ...rest });
  } catch (e) {
    noteTrouble(service);
    throw new RateLimitedError(`${service} unreachable (${e instanceof Error ? e.name : "error"})`, coolingDownMs(service) || undefined);
  }
  if (res.status === 429 || res.status >= 500) {
    const asked = parseRetryAfter(res.headers.get("retry-after"));
    const ms = noteTrouble(service, res.status === 429 ? (asked ?? (Number(process.env.UPSTREAM_PAUSE_MS) || 60_000)) : asked);
    void res.body?.cancel().catch(() => {});
    throw new RateLimitedError(`${service} returned ${res.status}`, ms || coolingDownMs(service) || undefined);
  }
  noteSuccess(service);
  return res;
}
