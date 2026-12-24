"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const OWNER_STEPS = [
  { num: "01", title: "Submit property details", desc: "Share your Joka apartment details and preferred service scope." },
  { num: "02", title: "Discuss service requirements", desc: "Review management scope, fee structure, and initial property baseline." },
  { num: "03", title: "Finalise the service agreement", desc: "Complete ownership verification and execute the management agreement." },
  { num: "04", title: "Begin property management", desc: "Tenant placement, rent tracking, upkeep, and monthly statements begin." },
];

const SEEKER_STEPS = [
  { num: "01", title: "Explore available properties", desc: "Browse verified Joka rental listings with transparent rent and furnishing details." },
  { num: "02", title: "Shortlist apartments", desc: "Compare BHK configurations, complex amenities, and move-in dates." },
  { num: "03", title: "Schedule property visits", desc: "Book an accompanied visit at a confirmed slot with our local team." },
  { num: "04", title: "Complete rental formalities", desc: "Finish verification, execute the agreement, and receive keys with photo records." },
];

export function HowItWorksTabs() {
  const [audience, setAudience] = useState<"owners" | "seekers">("owners");
  const steps = audience === "owners" ? OWNER_STEPS : SEEKER_STEPS;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
            How it works
          </p>
          <h2 className="mt-1.5 text-2xl font-bold text-[#262924] lg:text-[32px]">
            A clear, structured process for both sides
          </h2>
        </div>

        <div role="tablist" aria-label="Process audience" className="inline-flex rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-1">
          <button
            type="button"
            role="tab"
            aria-selected={audience === "owners"}
            onClick={() => setAudience("owners")}
            className={`min-h-[40px] rounded-lg px-4 text-sm font-semibold transition-colors ${
              audience === "owners"
                ? "bg-[#262924] text-[#F5F3EE]"
                : "text-[#5C635A] hover:text-[#262924]"
            }`}
          >
            Property Owners
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={audience === "seekers"}
            onClick={() => setAudience("seekers")}
            className={`min-h-[40px] rounded-lg px-4 text-sm font-semibold transition-colors ${
              audience === "seekers"
                ? "bg-[#262924] text-[#F5F3EE]"
                : "text-[#5C635A] hover:text-[#262924]"
            }`}
          >
            Rental Seekers
          </button>
        </div>
      </div>

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => (
          <div key={step.num} className="rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-6">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#262924] text-xs font-bold text-[#F5F3EE]">
              {step.num}
            </span>
            <h3 className="mt-4 text-base font-semibold text-[#262924]">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">{step.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <Link
          href={audience === "owners" ? "/rent-out" : "/rentals"}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#262924] px-5 py-2.5 text-sm font-semibold text-[#F5F3EE] hover:bg-[#373B34]"
        >
          {audience === "owners" ? "Start owner onboarding" : "Explore rental apartments"}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
