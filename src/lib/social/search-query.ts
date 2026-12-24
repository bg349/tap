/** Turn whatever someone typed or pasted into a search term: "@nova", a pasted invite or profile link, stray spaces. Pure, so it is easy to test. */
export function cleanSearch(raw: string): string {
  let q = raw.trim();
  const link = q.match(/\/(?:invite|u)\/([A-Za-z0-9_]{3,24})(?:[/?#]|$)/i);
  if (link) return link[1].toLowerCase();
  q = q.replace(/^@+/, "").trim();
  return q.slice(0, 30);
}

/** Exact username first, then usernames, then names that start with the term, then the rest in the order given. */
export function rankPeople<T extends { handle: string; displayName: string }>(people: T[], term: string): T[] {
  const t = term.toLowerCase();
  const score = (p: T) => (p.handle.toLowerCase() === t ? 0 : p.handle.toLowerCase().startsWith(t) ? 1 : p.displayName.toLowerCase().startsWith(t) ? 2 : 3);
  return people.map((p, i) => ({ p, i })).sort((a, b) => score(a.p) - score(b.p) || a.i - b.i).map((x) => x.p);
}
