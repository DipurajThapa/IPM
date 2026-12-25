import type { Metadata } from "next";
import Link from "next/link";
import { LINK } from "@/components/kit/look";
import { SECTION } from "@/components/kit/site";
import { LEGAL_PAGES, PAGE_GROUPS } from "@/config/pages";
import { GUIDES } from "@/content/guides";

export const metadata: Metadata = { title: "Site map", alternates: { canonical: "/sitemap" } };

export default function SiteMapPage() {
  const groups = [
    ...PAGE_GROUPS.map((g) => ({ title: g.title, links: g.links as readonly (readonly [string, string])[] })),
    { title: "Guides", links: GUIDES.map((g) => [`/blog/${g.slug}`, g.title] as const) },
    { title: "About this site", links: [["/", "Home"] as const, ...LEGAL_PAGES] },
  ];
  return (
    <div className={SECTION}>
      <h1 className="text-4xl font-medium">Site map</h1>
      <div className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="text-lg font-medium">{group.title}</h2>
            <ul className="mt-3 space-y-2">
              {group.links.map(([href, label]) => <li key={href}><Link href={href} className={LINK}>{label}</Link></li>)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
