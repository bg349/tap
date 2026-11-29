import type { MetadataRoute } from "next";

const BASE = "https://tap-rouge-five.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/signup", "/login", "/privacy", "/terms"].map((p) => ({ url: `${BASE}${p}`, changeFrequency: "monthly" as const, priority: p === "" ? 1 : 0.5 }));
}
