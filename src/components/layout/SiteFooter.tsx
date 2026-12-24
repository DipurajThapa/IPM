import React from "react";
import Link from "next/link";
import { Building2, Clock, Mail, MapPin } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="bg-[#071529] text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
        <div>
          <div className="flex items-center gap-2.5 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold tracking-wide">IBHAN</p>
              <p className="text-[10px] uppercase tracking-widest text-slate-400">
                Property Management
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            Dedicated residential apartment management and verified rental operations for absentee
            owners in Joka, Kolkata.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white">Quick Links</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/property-management" className="hover:text-white">Owner Services</Link></li>
            <li><Link href="/rentals" className="hover:text-white">Available Rentals</Link></li>
            <li><Link href="/rent-out" className="hover:text-white">List Your Property</Link></li>
            <li><Link href="/vendor-registration" className="hover:text-white">Vendor Empanelment</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white">Portals</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/owner" className="hover:text-white">Owner Portal</Link></li>
            <li><Link href="/tenant" className="hover:text-white">Tenant Portal</Link></li>
            <li><Link href="/vendor" className="hover:text-white">Vendor Portal</Link></li>
            <li><Link href="/admin" className="hover:text-white">Operator Console</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white">Pilot Operations</h3>
          <ul className="mt-3 space-y-2.5 text-sm text-slate-400">
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span>Joka, Kolkata, West Bengal</span>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span>contact@ibhanpm.local</span>
            </li>
            <li className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <span>Mon–Sat: 9:30 AM – 6:30 PM IST</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-slate-400 sm:flex-row sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Ibhan Property Management (IPM). Pilot Build.</p>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-white">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-white">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
