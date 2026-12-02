import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * /robots.txt. The public paper APIs stay crawlable because the paper pages load
 * their content from them, and Google needs to fetch them to render those pages.
 * Private pages are kept out of the index with `noindex` instead of Disallow, so
 * Google can actually see that tag.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/papers", "/api/config"],
        disallow: ["/api/", "/admin"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
