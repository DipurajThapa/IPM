import React from "react";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="bg-[#262924] text-[#B8BDB3]">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/ibhan_logo_dark.svg"
            alt="Ibhan Property Management"
            className="h-12 w-auto"
          />
          <p className="mt-4 text-sm leading-relaxed text-[#B8BDB3]">
            Diamond Harbour Road, Joka, Kolkata 700104, West Bengal.
          </p>
          <p className="mt-1 text-sm text-[#B8BDB3]">Mon–Sat, 9:30 am to 6:30 pm</p>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-[#F5F3EE]">
            Services
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm">
            <li><Link href="/property-management" className="hover:text-[#F5F3EE]">For owners</Link></li>
            <li><Link href="/rentals" className="hover:text-[#F5F3EE]">Approved rentals</Link></li>
            <li><Link href="/rent-out" className="hover:text-[#F5F3EE]">List your flat</Link></li>
            <li><Link href="/vendor-registration" className="hover:text-[#F5F3EE]">Vendor empanelment</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-[#F5F3EE]">
            Portals
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm">
            <li><Link href="/owner" className="hover:text-[#F5F3EE]">Owner portal</Link></li>
            <li><Link href="/tenant" className="hover:text-[#F5F3EE]">Resident portal</Link></li>
            <li><Link href="/vendor" className="hover:text-[#F5F3EE]">Vendor portal</Link></li>
            <li><Link href="/admin" className="hover:text-[#F5F3EE]">Operations desk</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-[#F5F3EE]">
            Help &amp; Legal
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm">
            <li><Link href="/contact" className="hover:text-[#F5F3EE]">Contact us</Link></li>
            <li><Link href="/accept-invite" className="hover:text-[#F5F3EE]">Accept invitation</Link></li>
            <li><Link href="/privacy" className="hover:text-[#F5F3EE]">Privacy notice</Link></li>
            <li><Link href="/terms" className="hover:text-[#F5F3EE]">Terms of service</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#444A41]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-[#B8BDB3] sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Ibhan Property Management. Relieved. Every detail is already handled.</p>
          <p>Pilot release · Joka, Kolkata</p>
        </div>
      </div>
    </footer>
  );
}
