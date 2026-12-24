/**
 * The "tap_offers" cookie remembers which suggestions a person has seen on this device. Entries are
 * `<first 8 chars of the person's id>.<kind>`, so two people sharing a phone or computer each get their own.
 * Old entries with no id (written before this) still count as seen, for whoever used the device then.
 */
const MAX_ENTRIES = 24;
const who = (userId: string) => userId.slice(0, 8);

export function seenOffers(cookie: string | undefined, userId: string): Set<string> {
  const out = new Set<string>();
  for (const entry of (cookie ?? "").split(",").filter(Boolean)) {
    const dot = entry.indexOf(".");
    if (dot < 0) out.add(entry);
    else if (entry.slice(0, dot) === who(userId)) out.add(entry.slice(dot + 1));
  }
  return out;
}

export function withOfferSeen(cookie: string | undefined, userId: string, kind: string): string {
  const have = (cookie ?? "").split(",").filter(Boolean);
  const entry = `${who(userId)}.${kind}`;
  if (have.includes(entry)) return have.join(",");
  return [...have, entry].slice(-MAX_ENTRIES).join(",");
}
