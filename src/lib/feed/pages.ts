import { LookupFailed } from "./lookup";

/** Reads a query in pages of 1000 rows (the API's per-request ceiling) until it runs dry or `max` rows are in. Throws LookupFailed if any page fails. */
export async function readAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error?: unknown }>,
  max = 12_000,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await page(from, from + 999);
    // A failed page must not look like a short history: streaks and boards would silently shrink.
    if (error || !data) throw new LookupFailed("activity");
    out.push(...(data as T[]));
    if (data.length < 1000) break;
  }
  return out;
}
