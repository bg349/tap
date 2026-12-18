import "server-only";
import { createHmac } from "node:crypto";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** The code Tap messages to the user on Xbox. It is derived from (not equal to) the on-screen code, so seeing the page isn't enough to answer it. */
export function xboxTypedCode(verifyCode: string): string | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return null;
  const h = createHmac("sha256", secret).update(`xbox-typed:${verifyCode}`).digest();
  return Array.from(h.subarray(0, 6), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

const last = new Map<string, number>();
/** One outgoing message per user per minute, so the button can't be used to spam someone's inbox. */
export function xboxSendAllowed(userId: string): boolean {
  const now = Date.now();
  if (now - (last.get(userId) ?? 0) < 60_000) return false;
  last.set(userId, now);
  return true;
}
