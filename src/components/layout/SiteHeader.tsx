"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, Phone, X } from "lucide-react";
import { SITE } from "@/config/site";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/property-management", label: "Property Management" },
  { href: "/rentals", label: "Rentals" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About Us" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between gap-6 px-4 sm:px-6 lg:h-[88px]">
        <Link href="/" onClick={close} className="shrink-0">
          <Image
            src="/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/ibhan_logo_light.svg"
            alt="Ibhan Property Management"
            width={1237}
            height={567}
            priority
            className="h-11 w-auto lg:h-14"
          />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-5 lg:flex xl:gap-7">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap border-b-2 py-1 text-[15px] font-medium ${
                  active ? "border-roof text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <a href={SITE.phoneHref} className="hidden items-center gap-2 whitespace-nowrap text-[15px] font-semibold xl:flex">
            <Phone className="h-4 w-4 text-roof" aria-hidden="true" />
            {SITE.phoneDisplay}
          </a>
          <Link href="/account" className="text-[15px] font-medium text-muted hover:text-ink">
            Login
          </Link>
          <Link
            href="/#manage-my-flat"
            className="inline-flex min-h-[46px] items-center whitespace-nowrap rounded-md bg-brass px-5 text-[15px] font-semibold text-ink hover:bg-brass-dark"
          >
            Manage my flat
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center lg:hidden"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open ? (
        <nav aria-label="Mobile" className="flex flex-col border-t border-line bg-white px-4 py-3 lg:hidden">
          {[...NAV_LINKS, { href: "/contact", label: "Contact" }, { href: "/register", label: "Register" }, { href: "/account", label: "Login" }].map(
            (item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={close}
                className="flex min-h-[48px] items-center border-b border-line text-[17px] font-medium last:border-0"
              >
                {item.label}
              </Link>
            )
          )}
        </nav>
      ) : null}
    </header>
  );
}
