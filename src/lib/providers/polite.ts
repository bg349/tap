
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

export class RateLimitedError extends Error {}

interface Entry { at: number; status: number; body: string; etag?: string; modified?: string }
interface Host { blockedUntil: number; tail: Promise<unknown>; last: number }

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
  const h = hosts.get(service) ?? { blockedUntil: 0, tail: Promise.resolve(), last: 0 };
  h.blockedUntil = Math.max(h.blockedUntil, Date.now() + ms);
  hosts.set(service, h);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function politeGet(service: string, url: string, o: PoliteOptions): Promise<{ status: number; body: string; stale: boolean }> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < (o.ttlMs ?? 0)) return { status: hit.status, body: hit.body, stale: false };
  const host = hosts.get(service) ?? { blockedUntil: 0, tail: Promise.resolve(), last: 0 };
  hosts.set(service, host);

  const blocked = (): { status: number; body: string; stale: boolean } => {
    if (hit && !o.noStale) return { status: hit.status, body: hit.body, stale: true };
    throw new RateLimitedError(`${service} rate limit (cooling down)`);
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
    } finally {
      host.last = Date.now();
    }
    if (res.status === 304 && hit) {
      hit.at = Date.now();
      return { status: hit.status, body: hit.body, stale: false };
    }
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after"));
      const ms = Number.isFinite(ra) && ra > 0 ? ra * 1000 : (o.cooldownMs ?? 120_000);
      host.blockedUntil = Date.now() + Math.min(ms, 15 * 60_000);
      console.error(`[${service}] 429 rate limit; pausing ${Math.round(Math.min(ms, 900_000) / 1000)}s`);
      return blocked();
    }
    if (res.status >= 500) {
      if (hit && !o.noStale) return { status: hit.status, body: hit.body, stale: true };
      throw new Error(`${service} returned ${res.status}`);
    }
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
