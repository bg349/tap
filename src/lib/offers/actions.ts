"use server";

import { cookies } from "next/headers";
import { getUser } from "@/lib/supabase/server";
import { withOfferSeen } from "./cookie";

const KINDS = ["push", "circle"];

/** Remember that this person has seen an offer on this browser, so it is not shown to them again. */
export async function dismissOffer(kind: string) {
  if (!KINDS.includes(kind) && !/^finish-[a-z]{2,20}$/.test(kind)) return;
  const user = await getUser();
  if (!user) return;
  const jar = await cookies();
  const now = jar.get("tap_offers")?.value;
  const next = withOfferSeen(now, user.id, kind);
  if (next === (now ?? "")) return;
  jar.set("tap_offers", next, { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
}
