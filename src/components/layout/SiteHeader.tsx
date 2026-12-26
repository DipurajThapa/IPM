"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { OwnerCta } from "@/components/forms/OwnerCta";
import { BTN, BTN_LIGHT, WRAP } from "@/components/kit/site";

const NAV_LINKS = [
  { href: "/property-management", label: "Property Management" },
  { href: "/rentals", label: "Rentals" },
  { href: "/communities", label: "Communities" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About Us" },
];
const MOBILE_LINKS = [{ href: "/", label: "Home" }, ...NAV_LINKS, { href: "/contact", label: "Contact" }, { href: "/register", label: "Register" }, { href: "/account", label: "Login" }];
const LOGO = "/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/";

export function SiteHeader() {
  const pathname = usePathname();
  // The phone menu belongs to the page it was opened on, so the back button leaves it closed.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const close = () => setOpenOn(null);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, []);
  // On the home page the header sits on the photograph.
  const over = pathname === "/" && !open;

  return (
    <header className={`site-chrome z-40 w-full ${pathname === "/" ? "absolute" : "sticky top-0 border-b border-line"} ${over ? "text-white" : "bg-white"}`}>
      <div className={`${WRAP} flex h-[76px] items-center justify-between gap-4 lg:h-[92px]`}>
        <Link href="/" onClick={close} className="shrink-0">
          {/* "light" is for light backgrounds, "dark" is the off-white one for the photo. */}
          <Image src={`${LOGO}ibhan_wordmark_${over ? "dark" : "light"}.svg`} alt="Ibhan Property Management" width={1237} height={437} priority className="h-8 w-auto lg:hidden" />
          <Image src={`${LOGO}ibhan_logo_${over ? "dark" : "light"}.svg`} alt="Ibhan Property Management" width={1237} height={567} priority className="hidden h-[52px] w-auto lg:block" />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-7 self-stretch lg:flex">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                className={`flex items-center whitespace-nowrap border-b-[3px] pt-[3px] text-sm font-bold ${active ? "border-brass" : "border-transparent hover:border-current"}`}>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-5 lg:flex">
          <Link href="/account" className="text-sm font-bold hover:underline">Login</Link>
          <OwnerCta className={`whitespace-nowrap !px-4 ${over ? BTN_LIGHT : BTN}`} icon={false} />
        </div>

        <button type="button" aria-label={open ? "Close navigation menu" : "Open navigation menu"} aria-expanded={open}
          onClick={() => setOpenOn(open ? null : pathname)} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center lg:hidden">
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open ? (
        <nav aria-label="Mobile" className="flex flex-col border-y border-line bg-white px-4 py-3 text-ink lg:hidden">
          {MOBILE_LINKS.map((item) => (
            <Link key={item.href} href={item.href} onClick={close} className="flex min-h-[48px] items-center border-b border-line text-[17px] font-bold last:border-0">
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
