import { SITE_URL } from "@/lib/site";
import type { MetadataRoute } from "next";

const BASE = SITE_URL;

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/signup", "/login", "/help", "/privacy", "/terms"].map((p) => ({ url: `${BASE}${p}`, changeFrequency: "monthly" as const, priority: p === "" ? 1 : 0.5 }));
}
