import Link from "next/link";
import { JsonLd } from "@/components/ui/JsonLd";
import { LEGAL_PAGES, PAGE_GROUPS } from "@/config/pages";
import { siteUrl } from "@/config/site";

type Crumb = readonly [href: string, name: string];

const NAMES = new Map<string, string>([...PAGE_GROUPS.flatMap((g): readonly Crumb[] => g.links), ...LEGAL_PAGES]);

/** Where this page sits, for visitors and for search engines. `leaf` is a guide or a flat under its section. */
export function Crumbs({ path, leaf, className = "" }: { path: string; leaf?: Crumb; className?: string }) {
  const trail: Crumb[] = [["/", "Home"], [path, NAMES.get(path) ?? path], ...(leaf ? [leaf] : [])];
  return (
    <nav aria-label="Breadcrumb" className={`text-sm text-muted ${className}`}>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: trail.map(([href, name], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${siteUrl()}${href}` })) }} />
      <ol className="flex flex-wrap items-center justify-[inherit] gap-x-2">
        {trail.map(([href, name], i) => (
          <li key={href} className="flex items-center gap-x-2">
            {i ? <span aria-hidden="true">/</span> : null}
            {i === trail.length - 1
              ? <span aria-current="page" className="font-semibold text-ink">{name}</span>
              : <Link href={href} className="inline-flex min-h-[32px] items-center underline underline-offset-4">{name}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
