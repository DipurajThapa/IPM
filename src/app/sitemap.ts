import type { MetadataRoute } from "next";
import { PUBLIC_PATHS } from "@/config/pages";
import { siteUrl } from "@/config/site";
import { getDb } from "@/db/client";
import { publicGuides } from "@/lib/guides";
import { getPublicListings } from "@/lib/rentals";

// Flats come and go, so the list is made on each request.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = await getDb();
  const flats = await getPublicListings(db);
  const guides = await publicGuides(db);
  return [
    ...PUBLIC_PATHS.map((path) => ({ url: `${siteUrl()}${path}` })),
    ...guides.map((g) => ({ url: `${siteUrl()}/blog/${g.slug}`, lastModified: g.updatedAt ?? g.publishedAt })),
    ...flats.map((f) => ({ url: `${siteUrl()}/rentals/${f.public_slug}` })),
  ];
}
