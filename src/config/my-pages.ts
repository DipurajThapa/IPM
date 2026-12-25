const PAGES = [
  { href: "/admin", name: "Staff desk", roles: ["admin"] },
  { href: "/owner", name: "Your flats", roles: ["owner", "owner_rep"] },
  { href: "/tenant", name: "Your home", roles: ["tenant"] },
  { href: "/vendor", name: "Your jobs", roles: ["vendor_manager", "technician"] },
];

/** The private pages these roles may open. */
export const pagesFor = (roles: string[]) => PAGES.filter((p) => p.roles.some((r) => roles.includes(r)));
