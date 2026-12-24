export const norm = (s: string) => s.toUpperCase().replace(/\s+/g, "");
export const hasCodeBase = (text: string, code: string) => norm(text).includes(norm(code));

/** What a "missing" result looked like: part of this code (cut off), a different TAP- code (an older one), or nothing at all. */
export type MissingKind = "partial" | "older" | "none";
export function classifyMissing(text: string, code: string): MissingKind {
  const t = norm(text), c = norm(code);
  const found = t.match(/TAP-[A-Z0-9]{0,4}(?:-[A-Z0-9]{0,4})?/g) ?? [];
  if (found.some((f) => f !== c && c.startsWith(f) && f.length > 4)) return "partial";
  if (found.some((f) => f !== c && f.length >= 8)) return "older";
  return "none";
}
