import "server-only";
import { upstreamFetch } from "@/lib/providers/polite";

/** Duolingo's public profile endpoint: no key needed. DUOLINGO_API_BASE can point at a mock for testing. */
const BASE = process.env.DUOLINGO_API_BASE ?? "https://www.duolingo.com/2017-06-30";
const UA = "Mozilla/5.0 (compatible; Tap/0.1; +https://github.com/bg349/tap)";

export interface DuolingoCourse {
  title: string;
  xp: number;
  id: string | null;
  learningLanguage: string | null;
}

export interface DuolingoProfile {
  username: string;
  name: string;
  bio: string;
  streak: number;
  totalXp: number;
  avatar: string | null;
  createdAt: number | null; // unix seconds
  courses: DuolingoCourse[];
  /** The course Duolingo says is active right now (what was most likely just practiced). */
  currentCourseId: string | null;
  /** YYYY-MM-DD (UTC-ish) of the most recent day the streak was extended. */
  lastPracticeDate: string | null;
  url: string;
}

/** Duolingo now returns an empty object when a `fields` filter is sent, so we ask for the full profile. */
/** Public profile, or null if there's no such account. Throws if Duolingo can't be reached. */
export async function fetchDuolingoProfile(username: string): Promise<DuolingoProfile | null> {
  const res = await upstreamFetch("duolingo", `${BASE}/users?username=${encodeURIComponent(username)}`, {
    headers: { Accept: "application/json", "User-Agent": UA },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Duolingo returned ${res.status}`);
  const body = (await res.json()) as { users?: Record<string, unknown>[] };
  const u = body.users?.[0] as
    | {
        username?: string; name?: string; bio?: string; streak?: number; totalXp?: number; picture?: string;
        creationDate?: number;
        courses?: { title?: string; xp?: number; id?: string; learningLanguage?: string }[];
        currentCourseId?: string;
        streakData?: { currentStreak?: { endDate?: string } | null };
      }
    | undefined;
  if (!u?.username) return null;
  const pic = typeof u.picture === "string" && u.picture ? u.picture : null;
  return {
    username: u.username,
    name: u.name || u.username,
    bio: u.bio ?? "",
    streak: u.streak ?? 0,
    totalXp: u.totalXp ?? 0,
    avatar: pic ? `${pic.startsWith("//") ? "https:" : ""}${pic}/xlarge` : null,
    createdAt: u.creationDate ?? null,
    courses: (u.courses ?? [])
      .filter((c) => c.title)
      .map((c) => ({ title: c.title as string, xp: c.xp ?? 0, id: c.id ?? null, learningLanguage: c.learningLanguage ?? null }))
      .sort((a, b) => b.xp - a.xp),
    currentCourseId: u.currentCourseId ?? null,
    lastPracticeDate: u.streakData?.currentStreak?.endDate ?? null,
    url: `https://www.duolingo.com/profile/${u.username}`,
  };
}
