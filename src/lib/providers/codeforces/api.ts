import "server-only";

/** Codeforces' public API: no key needed. It allows about one request per 2 seconds per IP, so we make as few as possible. */
const BASE = process.env.CODEFORCES_API_BASE ?? "https://codeforces.com/api";

export interface CfProfile {
  handle: string;
  /** Name, city and organisation joined: the fields a user can type the one-time code into. */
  editable: string;
  rating: number | null;
  maxRating: number | null;
  rank: string | null;
  avatar: string | null;
  url: string;
  createdAt: number | null;
  friendOf: number;
}

export interface CfSolve {
  id: number;
  problem: string; // e.g. "1700A · Name"
  rating: number | null;
  createdAt: number; // unix seconds
  url: string;
}

async function call<T>(path: string): Promise<T | null> {
  const res = await fetch(`${BASE}/${path}`, { headers: { Accept: "application/json", "User-Agent": "Tap/0.1 (https://github.com/bg349/tap)" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  const body = (await res.json().catch(() => null)) as { status?: string; comment?: string; result?: T } | null;
  if (body?.status === "FAILED" && /not found|handles?:/i.test(body.comment ?? "")) return null; // unknown handle
  if (!res.ok || body?.status !== "OK") throw new Error(`Codeforces returned ${res.status}${body?.comment ? `: ${body.comment}` : ""}`);
  return body.result ?? null;
}

/** Public profile, or null if there's no such handle. Throws if Codeforces can't be reached. */
export async function fetchCfProfile(handle: string): Promise<CfProfile | null> {
  const r = await call<{ handle: string; firstName?: string; lastName?: string; city?: string; organization?: string; rating?: number; maxRating?: number; rank?: string; titlePhoto?: string; registrationTimeSeconds?: number; friendOfCount?: number }[]>(
    `user.info?handles=${encodeURIComponent(handle)}`,
  );
  const u = r?.[0];
  if (!u) return null;
  return {
    handle: u.handle,
    editable: [u.firstName, u.lastName, u.city, u.organization].filter(Boolean).join(" "),
    rating: u.rating ?? null,
    maxRating: u.maxRating ?? null,
    rank: u.rank ?? null,
    avatar: u.titlePhoto?.startsWith("//") ? `https:${u.titlePhoto}` : u.titlePhoto ?? null,
    url: `https://codeforces.com/profile/${encodeURIComponent(u.handle)}`,
    createdAt: u.registrationTimeSeconds ?? null,
    friendOf: u.friendOfCount ?? 0,
  };
}

/** Accepted submissions among the latest ones, newest first. */
export async function fetchCfSolves(handle: string): Promise<CfSolve[]> {
  const r = await call<{ id: number; contestId?: number; creationTimeSeconds: number; verdict?: string; problem: { contestId?: number; index: string; name: string; rating?: number } }[]>(
    `user.status?handle=${encodeURIComponent(handle)}&from=1&count=15`,
  );
  const out: CfSolve[] = [];
  for (const s of r ?? []) {
    if (s.verdict !== "OK") continue;
    const cid = s.problem.contestId ?? s.contestId;
    out.push({
      id: s.id,
      problem: `${cid ?? ""}${s.problem.index} · ${s.problem.name}`,
      rating: s.problem.rating ?? null,
      createdAt: s.creationTimeSeconds,
      url: cid ? `https://codeforces.com/problemset/problem/${cid}/${s.problem.index}` : `https://codeforces.com/profile/${encodeURIComponent(handle)}`,
    });
  }
  return out;
}
