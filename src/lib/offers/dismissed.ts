import "server-only";
import { cookies } from "next/headers";
import { seenOffers } from "./cookie";

export type OfferKind = "push" | "circle";
export const OFFER_COOKIE = "tap_offers";

/** Offers this person has dismissed (or acted on) on this browser. Stored in a cookie so no database change is needed. */
export async function dismissedOffers(userId: string): Promise<Set<string>> {
  return seenOffers((await cookies()).get(OFFER_COOKIE)?.value, userId);
}
