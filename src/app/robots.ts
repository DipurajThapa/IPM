import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";

/** Search and AI crawlers may read every public page. Signed-in areas and private links stay out. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/api/v1/documents/"], disallow: ["/api/", "/admin", "/owner", "/tenant", "/vendor$", "/vendor/", "/account", "/accept-invite", "/visit", "/stop"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
