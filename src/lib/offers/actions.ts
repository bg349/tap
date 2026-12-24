"use server";

import { cookies } from "next/headers";

const KINDS = ["push", "circle"];

/** Remember that this browser has seen an offer, so it is never shown again. */
export async function dismissOffer(kind: string) {
  if (!KINDS.includes(kind)) return;
  const jar = await cookies();
  const have = (jar.get("tap_offers")?.value ?? "").split(",").filter(Boolean);
  if (have.includes(kind)) return;
  jar.set("tap_offers", [...have, kind].join(","), { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
}
