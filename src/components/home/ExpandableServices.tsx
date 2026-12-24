"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, CheckCircle2, ChevronDown, Home, ShieldCheck, Wrench } from "lucide-react";

const SERVICE_ITEMS = [
  {
    id: "property-management",
    icon: Building2,
    title: "Property Management",
    summary: "End-to-end care, planned inspections, and one monthly owner statement.",
    image: "/images/hero-entrance.jpg",
    imageAlt: "Residential apartment building entrance in Joka, South Kolkata",
    activities: [
      "Ownership and authority verification at onboarding",
      "Two planned condition inspections every year with photo notes",
      "Monthly owner statements reconciling rent, upkeep, and net payout",
      "Renewal tracking and structured move-in / move-out handovers",
    ],
    benefits: "Peace of mind for local and out-of-town owners with one accountable desk.",
    ctaLabel: "Explore Property Management",
    ctaHref: "/property-management",
  },
  {
    id: "rental-management",
    icon: Home,
    title: "Rental Management",
    summary: "Verified listings, accompanied visits, screening, and agreement coordination.",
    image: "/images/living-room.jpg",
    imageAlt: "Bright apartment living room in Joka ready for rental",
    activities: [
      "Redacted public listings that protect owner and flat privacy",
      "Accompanied viewing appointments with prospective residents",
      "Consent-based verification and background documentation",
      "Move-in condition baseline and key custody tracking",
    ],
    benefits: "Faster placement of vetted residents without unverified walk-ins.",
    ctaLabel: "Browse Approved Rentals",
    ctaHref: "/rentals",
  },
  {
    id: "maintenance-coordination",
    icon: Wrench,
    title: "Maintenance Coordination",
    summary: "Vetted local vendors, pre-approved spend limits, and independent QA checks.",
    image: "/images/lobby-detail.jpg",
    imageAlt: "Clean residential apartment lobby and interior finishes",
    activities: [
      "Prompt triage of plumbing, electrical, and carpentry requests",
      "Owner approval enforced before chargeable repairs proceed",
      "Independent completion verification with before/after evidence",
      "Preventive quarterly and seasonal apartment upkeep",
    ],
    benefits: "Zero surprise bills and verified workmanship on every repair.",
    ctaLabel: "Request Owner Onboarding",
    ctaHref: "/rent-out",
  },
  {
    id: "tenant-support",
    icon: ShieldCheck,
    title: "Tenant Support",
    summary: "Responsive resident desk for rent schedules, repairs, and renewals.",
    image: "/images/living-room.jpg",
    imageAlt: "Well-maintained apartment interior for Joka residents",
    activities: [
      "Dedicated resident portal for rent schedules and receipts",
      "Simple maintenance ticket logging with live status updates",
      "7-day welcome check after move-in",
      "Clear notice, renewal, and deposit settlement tracking",
    ],
    benefits: "A predictable, transparent living experience that retains good residents.",
    ctaLabel: "Explore Available Homes",
    ctaHref: "/rentals",
  },
];

export function ExpandableServices() {
  const [selectedId, setSelectedId] = useState<string>(SERVICE_ITEMS[0].id);
  const active = SERVICE_ITEMS.find((s) => s.id === selectedId) ?? SERVICE_ITEMS[0];

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SERVICE_ITEMS.map((item) => {
          const Icon = item.icon;
          const isSelected = item.id === selectedId;
          return (
            <button
              key={item.id}
              type="button"
              aria-expanded={isSelected}
              onClick={() => setSelectedId(item.id)}
              className={`flex flex-col justify-between rounded-xl border p-6 text-left transition-all duration-150 ${
                isSelected
                  ? "border-[#262924] bg-[#FFFFFF] shadow-md ring-1 ring-[#262924]"
                  : "border-[#DDD9D0] bg-[#FFFFFF] hover:border-[#5B7186]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#EAE6DD] text-[#262924]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-[#5C635A] transition-transform ${isSelected ? "rotate-180 text-[#262924]" : ""}`}
                    aria-hidden="true"
                  />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#262924]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">{item.summary}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#3D5266]">
                {isSelected ? "Showing details below" : "View activities & benefits"}
              </span>
            </button>
          );
        })}
      </div>

      {/* Shared detail panel */}
      <div className="mt-6 grid items-center gap-8 rounded-2xl border border-[#DDD9D0] bg-[#FFFFFF] p-6 shadow-sm lg:grid-cols-12 lg:p-8">
        <div className="overflow-hidden rounded-xl border border-[#DDD9D0] lg:col-span-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={active.image}
            alt={active.imageAlt}
            className="aspect-[4/3] w-full object-cover"
          />
        </div>
        <div className="lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5B7186]">
            Service details
          </p>
          <h3 className="mt-1.5 text-2xl font-bold text-[#262924]">{active.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">{active.benefits}</p>
          <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {active.activities.map((act) => (
              <li key={act} className="flex items-start gap-2 text-sm text-[#1E211D]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A5A]" aria-hidden="true" />
                <span>{act}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <Link
              href={active.ctaHref}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4943A] px-5 py-2.5 text-sm font-semibold text-[#1E211D] transition-colors hover:bg-[#C0822D]"
            >
              {active.ctaLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
