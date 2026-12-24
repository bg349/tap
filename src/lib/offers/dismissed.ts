import "server-only";
import { cookies } from "next/headers";

export type OfferKind = "push" | "circle";
export const OFFER_COOKIE = "tap_offers";

/** Offers this browser has dismissed (or acted on). Stored in a cookie so no database change is needed. */
export async function dismissedOffers(): Promise<Set<string>> {
  const v = (await cookies()).get(OFFER_COOKIE)?.value ?? "";
  return new Set(v.split(",").filter(Boolean));
}
