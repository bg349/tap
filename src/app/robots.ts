import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/privacy", "/terms"], disallow: ["/api/", "/account", "/friends", "/notifications", "/u/", "/groups", "/tapcap", "/welcome"] }],
    sitemap: "https://tap-rouge-five.vercel.app/sitemap.xml",
  };
}
