import { SITE_URL } from "@/lib/site";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/help", "/privacy", "/terms"], disallow: ["/api/", "/account", "/friends", "/notifications", "/u/", "/p/", "/invite", "/circle/", "/first-month", "/leaderboard", "/admin", "/profile", "/groups", "/tapcap", "/welcome"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
