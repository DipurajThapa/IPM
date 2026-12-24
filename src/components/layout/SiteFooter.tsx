import React from "react";
import Link from "next/link";
import { Clock, MapPin, Phone } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="bg-[#262924] text-[#B8BDB3]">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/Ibhan_Brand_Asset_Pack_v1.0/01-logo/svg/ibhan_logo_dark.svg"
            alt="Ibhan Property Management"
            className="h-12 w-auto"
          />
          <p className="mt-4 text-sm leading-relaxed text-[#B8BDB3]">
            Residential property management and verified rental support in Joka, Kolkata.
          </p>
          <div className="mt-4 space-y-2 text-xs text-[#B8BDB3]">
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4943A]" aria-hidden="true" />
              <span>Diamond Harbour Road, Joka, Kolkata 700104, West Bengal</span>
            </p>
            <p className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#D4943A]" aria-hidden="true" />
              <span>Mon to Sat, 9:30 am to 6:30 pm</span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-3.5 w-3.5 shrink-0 text-[#D4943A]" aria-hidden="true" />
              <Link href="/contact" className="hover:text-[#F5F3EE]">
                Schedule a callback
              </Link>
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-xs">
            <a
              href="https://www.facebook.com/ibhanpropertymanagement"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center rounded-md border border-[#444A41] px-2.5 text-[#F5F3EE] hover:border-[#D4943A]"
            >
              Facebook
            </a>
            <a
              href="https://www.instagram.com/ibhanproperty/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center rounded-md border border-[#444A41] px-2.5 text-[#F5F3EE] hover:border-[#D4943A]"
            >
              @ibhanproperty
            </a>
            <a
              href="https://www.linkedin.com/company/ibhan-property-management"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center rounded-md border border-[#444A41] px-2.5 text-[#F5F3EE] hover:border-[#D4943A]"
            >
              LinkedIn
            </a>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-[#F5F3EE]">
            Navigation
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm">
            <li><Link href="/" className="hover:text-[#F5F3EE]">Home</Link></li>
            <li><Link href="/property-management" className="hover:text-[#F5F3EE]">Property Management</Link></li>
            <li><Link href="/rentals" className="hover:text-[#F5F3EE]">Rentals</Link></li>
            <li><Link href="/blog" className="hover:text-[#F5F3EE]">Blog &amp; Joka Guides</Link></li>
            <li><Link href="/about" className="hover:text-[#F5F3EE]">About Us</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-[#F5F3EE]">
            Services &amp; Coverage
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm">
            <li><Link href="/rent-out" className="hover:text-[#F5F3EE]">Owner Onboarding</Link></li>
            <li><Link href="/rentals" className="hover:text-[#F5F3EE]">Verified Rental Search</Link></li>
            <li className="text-[#B8BDB3]">Joka Coverage: Godrej Seven, 102, DTC</li>
            <li><Link href="/vendor-registration" className="hover:text-[#F5F3EE]">Partner as a Vendor</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-widest text-[#F5F3EE]">
            Account &amp; Legal
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm">
            <li><Link href="/register" className="hover:text-[#F5F3EE]">Register</Link></li>
            <li><Link href="/account" className="hover:text-[#F5F3EE]">Owner &amp; Tenant Login</Link></li>
            <li><Link href="/contact" className="hover:text-[#F5F3EE]">Contact Us</Link></li>
            <li><Link href="/privacy" className="hover:text-[#F5F3EE]">Privacy Policy</Link></li>
            <li><Link href="/terms" className="hover:text-[#F5F3EE]">Terms of Service</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#444A41]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-[#B8BDB3] sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Ibhan Property Management. Your property. Our responsibility.</p>
          <p>Joka, South Kolkata</p>
        </div>
      </div>
    </footer>
  );
}
