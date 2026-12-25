/** Every public page, grouped. The footer, the site map page and sitemap.xml all read this one list. */
export const PAGE_GROUPS = [
  {
    title: "For owners",
    links: [["/property-management", "Property Management"], ["/rent-out", "List your flat for rent"], ["/register", "Register"]],
  },
  {
    title: "For renters",
    links: [["/rentals", "Flats for rent"], ["/communities", "Communities we cover"], ["/blog", "Joka guides"]],
  },
  {
    title: "Ibhan",
    links: [["/about", "About Us"], ["/contact", "Contact"], ["/faq", "Questions and answers"], ["/vendor-registration", "Work with us as a vendor"]],
  },
] as const;

export const LEGAL_PAGES = [["/privacy", "Privacy"], ["/terms", "How we work"], ["/sitemap", "Site map"]] as const;

export const PUBLIC_PATHS: string[] = ["/", ...PAGE_GROUPS.flatMap((g) => g.links.map(([href]) => href)), ...LEGAL_PAGES.map(([href]) => href)];
