import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Building2, Home, Info, KeyRound } from "lucide-react";
import { LINK } from "@/components/kit/look";
import { PageHero } from "@/components/ui/PageHero";
import { InfoCard, Section } from "@/components/ui/Section";
import { LEGAL_PAGES, PAGE_GROUPS } from "@/config/pages";
import { getDb } from "@/db/client";
import { publicGuides } from "@/lib/guides";

export const metadata: Metadata = { title: "Site map", alternates: { canonical: "/sitemap" }, description: "Every page on the Ibhan website: flats for rent, help for owners, guides and contact." };

/** One for each group, in the order they are listed. */
const ICONS = [KeyRound, Home, Building2, BookOpen, Info];

// Staff can publish or hide a guide at any time.
export const dynamic = "force-dynamic";

export default async function SiteMapPage() {
  const guides = await publicGuides(await getDb());
  const groups = [
    ...PAGE_GROUPS.map((g) => ({ title: g.title, links: g.links as readonly (readonly [string, string])[] })),
    { title: "Guides", links: guides.map((g) => [`/blog/${g.slug}`, g.title] as const) },
    { title: "About this site", links: [["/", "Home"] as const, ...LEGAL_PAGES] },
  ];
  return (
    <>
      <PageHero path="/sitemap" title="Site map" intro="Every page on this site, grouped by who it is for." image="/images/apartment-towers.webp" alt="Apartment towers in a gated community in Joka" />
      <Section dark>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
          {groups.map((group, i) => (
            <InfoCard key={group.title} icon={ICONS[i] ?? Info} title={group.title}>
              <ul className="w-full divide-y divide-line">
                {group.links.map(([href, label]) => <li key={href} className="py-3"><Link href={href} className={`${LINK} text-sm`}>{label}</Link></li>)}
              </ul>
            </InfoCard>
          ))}
        </div>
      </Section>
    </>
  );
}
