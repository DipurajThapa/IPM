import type { MetadataRoute } from "next";
import { PUBLIC_PATHS } from "@/config/pages";
import { siteUrl } from "@/config/site";
import { GUIDES } from "@/content/guides";
import { getDb } from "@/db/client";
import { getPublicListings } from "@/lib/rentals";

// Flats come and go, so the list is made on each request.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const flats = await getPublicListings(await getDb());
  return [
    ...PUBLIC_PATHS.map((path) => ({ url: `${siteUrl()}${path}` })),
    ...GUIDES.map((g) => ({ url: `${siteUrl()}/blog/${g.slug}`, lastModified: g.publishedAt })),
    ...flats.map((f) => ({ url: `${siteUrl()}/rentals/${f.public_slug}` })),
  ];
}
