import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

const INCLUDED = [
  "Ownership and representation verification before activation",
  "Room-by-room condition baseline and key custody register",
  "Redacted public rental marketing (no private unit exposure)",
  "Structured tenant applications and human-reviewed screening",
  "Rent schedule tracking and separate security deposit ledger",
  "Multi-trade repair coordination with owner approval gates and QA",
];

export default function PropertyManagementPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-[#5C635A]">
        For Absentee Owners
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
        End-to-End Residential Apartment Management in Joka, Kolkata
      </h1>
      <p className="mt-4 max-w-2xl text-base text-slate-600">
        IPM acts as your accountable local property manager with explicit approval thresholds,
        verifiable inspections, and transparent financial statements.
      </p>

      <div className="mt-8 overflow-hidden rounded-xl border border-[#DDD9D0] bg-[#FFFFFF]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/living-room.jpg"
          alt="Calm, uncluttered apartment living room in Kolkata prepared for move-in with natural morning daylight."
          className="h-64 w-full object-cover sm:h-80"
        />
      </div>

      <div className="mt-8 rounded-2xl border border-[#DDD9D0] bg-[#FFFFFF] p-8">
        <h2 className="text-lg font-semibold text-slate-900">What Is Included</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {INCLUDED.map((item) => (
            <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <div className="mt-8">
          <Link
            href="/rent-out"
            className="inline-flex items-center gap-2 rounded-lg bg-[#262924] px-5 py-3 text-sm font-semibold text-white hover:bg-[#373B34]"
          >
            Request Management Assessment
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
