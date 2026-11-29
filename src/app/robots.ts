import { SITE_URL } from "@/lib/site";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/privacy", "/terms"], disallow: ["/api/", "/account", "/friends", "/notifications", "/u/", "/groups", "/tapcap", "/welcome"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
