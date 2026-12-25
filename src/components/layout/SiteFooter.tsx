import Link from "next/link";
import Image from "next/image";
import { SITE } from "@/config/site";

const GROUPS = [
  {
    title: "For owners",
    links: [
      ["/property-management", "Property Management"],
      ["/rent-out", "List your flat for rent"],
      ["/property-management#vacant", "Empty flat care"],
      ["/property-management#repairs", "Repairs"],
    ],
  },
  {
    title: "For renters",
    links: [
      ["/rentals", "Flats for rent"],
      ["/rentals#tell-us", "Tell us what you need"],
      ["/blog", "Joka guides"],
    ],
  },
  {
    title: "Ibhan",
    links: [
      ["/about", "About Us"],
      ["/contact", "Contact"],
      ["/register", "Register"],
      ["/account", "Owner and tenant login"],
      ["/vendor-registration", "Work with us as a vendor"],
    ],
  },
];

const SOCIAL = [
  ["https://www.facebook.com/ibhanpropertymanagement", "Facebook"],
  ["https://www.instagram.com/ibhanproperty/", "Instagram"],
  ["https://www.linkedin.com/company/ibhan-property-management", "LinkedIn"],
];

export function SiteFooter() {
  return (
    <footer className="bg-ink text-white/75">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="md:col-span-3 lg:col-span-1">
          <Image
            src="/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/ibhan_logo_mono_white.svg"
            alt="Ibhan Property Management"
            width={1237}
            height={567}
            className="h-16 w-auto"
          />
          <address className="mt-6 space-y-1.5 text-[15px] not-italic">
            <p className="max-w-xs">{SITE.address}</p>
            <p>{SITE.hours}</p>
            <p>
              <a href={SITE.phoneHref} className="font-semibold text-white hover:underline">{SITE.phoneDisplay}</a>
            </p>
            <p>
              <a href={`mailto:${SITE.email}`} className="text-white hover:underline">{SITE.email}</a>
            </p>
          </address>
          <ul className="mt-5 flex gap-5 text-[15px]">
            {SOCIAL.map(([href, label]) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-white hover:underline">{label}</a>
              </li>
            ))}
          </ul>
        </div>
        {GROUPS.map((group) => (
          <div key={group.title}>
            <h2 className="text-base font-semibold tracking-normal text-white">{group.title}</h2>
            <ul className="mt-3 space-y-2.5 text-[15px]">
              {group.links.map(([href, label]) => (
                <li key={label}>
                  <Link href={href} className="hover:text-white hover:underline">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-3 px-4 py-5 text-sm sm:px-6 lg:flex-row lg:justify-between">
          <p>
            © {new Date().getFullYear()} Ibhan Property Management. Photos on this site are illustrations made with AI,
            except on a flat&apos;s own page, where they show that flat.
          </p>
          <p className="flex shrink-0 gap-5">
            <Link href="/privacy" className="hover:text-white hover:underline">Privacy</Link>
            <Link href="/terms" className="hover:text-white hover:underline">Terms</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
