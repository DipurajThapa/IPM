"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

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

  return (
    <header className="sticky top-0 z-40 border-b border-[#DDD9D0] bg-[#F5F3EE]/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:h-20">
        <Link href="/" className="flex shrink-0 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/ibhan_wordmark_light.svg"
            alt="Ibhan Property Management"
            className="h-7 w-auto lg:h-8"
          />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`py-1 text-[15px] font-medium transition-colors duration-150 ${
                  active
                    ? "border-b-2 border-[#D4943A] text-[#262924]"
                    : "text-[#5C635A] hover:text-[#262924]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href="/register"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-[#262924]/25 px-4 text-sm font-semibold text-[#262924] transition-colors duration-150 hover:bg-[#EAE6DD]"
          >
            Register
          </Link>
          <Link
            href="/account"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-[#D4943A] px-4 text-sm font-semibold text-[#1E211D] shadow-sm transition-colors duration-150 hover:bg-[#C0822D]"
          >
            Login
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#262924] hover:bg-[#EAE6DD] lg:hidden"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open ? (
        <div className="border-t border-[#DDD9D0] bg-[#FFFFFF] px-4 py-4 lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-base font-medium text-[#1E211D] hover:bg-[#EAE6DD]"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#DDD9D0] pt-3">
              <Link
                href="/register"
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-[#262924] px-3 text-sm font-semibold text-[#262924]"
              >
                Register
              </Link>
              <Link
                href="/account"
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg bg-[#D4943A] px-3 text-sm font-semibold text-[#1E211D]"
              >
                Login
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
