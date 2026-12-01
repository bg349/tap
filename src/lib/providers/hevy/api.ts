import "server-only";
import { summarizeWorkout, type HevyWorkout, type RawWorkout } from "./summary";

/**
 * Hevy's official API. Each person pastes their own API key (Hevy Pro: hevy.com/settings?developer).
 * The key is read-only for us: we only list the owner's recent workouts. Never logged or sent to the browser.
 */
const BASE = process.env.HEVY_API_BASE ?? "https://api.hevyapp.com/v1";

export interface HevyUser { id: string; name: string; url: string }
export class HevyAuthError extends Error {}

async function call<T>(path: string, key: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    headers: { Accept: "application/json", "api-key": key, "User-Agent": "Tap/0.1" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 401 || res.status === 403) throw new HevyAuthError("Hevy rejected the API key");
  if (!res.ok) throw new Error(`Hevy returned ${res.status}`);
  return (await res.json()) as T;
}

/** Looks up whose key this is. Throws HevyAuthError for a bad key, Error if Hevy can't be reached. */
export async function fetchHevyUser(key: string): Promise<HevyUser> {
  const r = await call<{ data?: { id?: string; name?: string; url?: string } }>("user/info", key);
  const name = r.data?.name?.trim();
  if (!name) throw new Error("Hevy returned no username");
  return { id: String(r.data?.id ?? name), name, url: r.data?.url ?? `https://hevy.com/user/${encodeURIComponent(name)}` };
}

/** The latest workouts, newest first. */
export async function fetchHevyWorkouts(key: string): Promise<HevyWorkout[]> {
  const r = await call<{ workouts?: RawWorkout[] }>("workouts?page=1&pageSize=10", key);
  return (r.workouts ?? []).filter((w) => w.id && w.start_time).map(summarizeWorkout);
}
