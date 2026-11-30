/** Why we suggest someone: mutual friends first, then apps you both use. Pure, so it is easy to test. */
export function suggestionReason(mutual: number, sharedNames: string[]): string {
  const parts: string[] = [];
  if (mutual > 0) parts.push(`${mutual} mutual friend${mutual === 1 ? "" : "s"}`);
  if (sharedNames.length === 1) parts.push(`Also on ${sharedNames[0]}`);
  else if (sharedNames.length === 2) parts.push(`Also on ${sharedNames[0]} and ${sharedNames[1]}`);
  else if (sharedNames.length > 2) parts.push(`${sharedNames.length} apps in common`);
  return parts.length ? parts.join(" · ") : "New on Tap";
}
