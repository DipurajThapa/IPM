"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { PILL, PILL_LIGHT, WRAP } from "@/components/kit/site";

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
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const close = () => setOpen(false);
  // On the home page the header sits on the photograph.
  const over = pathname === "/" && !open;

  return (
    <header className={`z-40 w-full ${pathname === "/" ? "absolute" : "sticky top-0 border-b border-line"} ${over ? "text-white" : "bg-white"}`}>
      <div className={`${WRAP} flex h-[76px] items-center justify-between gap-4 lg:h-[92px]`}>
        <Link href="/" onClick={close} className="shrink-0">
          <Image src={`${LOGO}ibhan_logo_${over ? "mono_white" : "light"}.svg`} alt="Ibhan Property Management" width={1237} height={567} priority className="h-11 w-auto lg:h-[52px]" />
        </Link>

        <nav aria-label="Primary" className={`hidden items-center gap-1 rounded-full p-1.5 lg:flex ${over ? "bg-white/15 backdrop-blur" : "bg-linen"}`}>
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${active ? "bg-white text-ink shadow-card" : over ? "hover:bg-white/15" : "text-muted hover:text-ink"}`}>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-5 lg:flex">
          <Link href="/account" className="text-sm font-medium hover:underline">Login</Link>
          <Link href="/#manage-my-flat" className={`whitespace-nowrap ${over ? PILL_LIGHT : PILL}`}>Manage my flat</Link>
        </div>

        <button type="button" aria-label={open ? "Close navigation menu" : "Open navigation menu"} aria-expanded={open}
          onClick={() => setOpen((v) => !v)} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center lg:hidden">
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open ? (
        <nav aria-label="Mobile" className="flex flex-col border-y border-line bg-white px-4 py-3 text-ink lg:hidden">
          {MOBILE_LINKS.map((item) => (
            <Link key={item.href} href={item.href} onClick={close} className="flex min-h-[48px] items-center border-b border-line text-[17px] font-medium last:border-0">
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
