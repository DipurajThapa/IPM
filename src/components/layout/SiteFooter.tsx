import Link from "next/link";
import Image from "next/image";
import { SITE } from "@/config/site";
import { LEGAL_PAGES, PAGE_GROUPS } from "@/config/pages";

const SOCIAL = [
  ["https://www.facebook.com/ibhanpropertymanagement", "Facebook"],
  ["https://www.instagram.com/ibhanproperty/", "Instagram"],
  ["https://www.linkedin.com/company/ibhan-property-management", "LinkedIn"],
];

export function SiteFooter() {
  return (
    <footer className="site-chrome border-t border-line bg-white text-muted">
      <div className="mx-auto grid max-w-[1180px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="md:col-span-3 lg:col-span-1">
          <Image
            src="/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/ibhan_logo_light.svg"
            alt="Ibhan Property Management"
            width={1237}
            height={567}
            className="h-16 w-auto"
          />
          <address className="mt-6 space-y-1.5 text-sm not-italic">
            <p className="max-w-xs">{SITE.address}</p>
            <p>{SITE.hours}</p>
            <p>
              <a href={SITE.phoneHref} className="font-semibold text-ink hover:underline">{SITE.phoneDisplay}</a>
            </p>
            <p>
              <a href={`mailto:${SITE.email}`} className="text-ink hover:underline">{SITE.email}</a>
            </p>
          </address>
          <ul className="mt-5 flex gap-5 text-sm">
            {SOCIAL.map(([href, label]) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-ink hover:underline">{label}</a>
              </li>
            ))}
          </ul>
        </div>
        {PAGE_GROUPS.map((group) => (
          <div key={group.title}>
            <h2 className="text-base font-bold tracking-normal text-ink">{group.title}</h2>
            <ul className="mt-2 text-sm [&_a]:inline-block [&_a]:py-1.5">
              {group.links.map(([href, label]) => (
                <li key={label}>
                  <Link href={href} className="hover:text-ink hover:underline">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-3 px-4 py-5 text-sm sm:px-6 lg:flex-row lg:justify-between">
          <p>
            © {new Date().getFullYear()} Ibhan Property Management. Photos on this site are illustrations made with AI,
            except on a flat&apos;s own page, where they show that flat.
          </p>
          <p className="flex flex-wrap gap-x-5 gap-y-2 whitespace-nowrap">
            {LEGAL_PAGES.map(([href, label]) => <Link key={href} href={href} className="hover:text-ink hover:underline">{label}</Link>)}
            <Link href="/account" className="hover:text-ink hover:underline">Owner and tenant login</Link>
          </p>
        </div>
      </div>
      <Image src="/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/ibhan_wordmark_light.svg" alt="" width={1237} height={437} className="mx-auto h-auto w-full max-w-[1180px] px-4 pb-6 opacity-10 sm:px-6" />
    </footer>
  );
}
