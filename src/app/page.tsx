import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardCheck, ShieldCheck, Wrench } from "lucide-react";

const PILLARS = [
  {
    icon: ShieldCheck,
    title: "Verified Authority & Custody",
    desc: "Documented owner verification, key custody registers, and controlled access before any listing goes live.",
  },
  {
    icon: ClipboardCheck,
    title: "Structured Inspections",
    desc: "Room-by-room condition baselines, move-in/move-out evidence, and scheduled preventive checks.",
  },
  {
    icon: Wrench,
    title: "Multi-Trade Maintenance QA",
    desc: "Empanelled vendors, owner-approved quotes, and independent quality sign-off before closure.",
  },
  {
    icon: CheckCircle2,
    title: "Reconciled Reporting",
    desc: "Clear rent schedules, separate security deposit tracking, and auditable owner statements.",
  },
];

const PROCESS_STEPS = [
  { step: "1", title: "Owner Enquiry", desc: "Share your apartment details and management goals privately." },
  { step: "2", title: "Authority & Audit", desc: "Verify ownership documents and sign the management scope." },
  { step: "3", title: "Readiness Check", desc: "Complete room inspection, inventory, and any needed repairs." },
  { step: "4", title: "Verified Placement", desc: "Publish redacted listing, screen applicants, and execute tenancy." },
  { step: "5", title: "Ongoing Care", desc: "Track rent, handle maintenance QA, and review monthly statements." },
];

export default function HomePage() {
  return (
    <div>
      {/* Hero Section (PrimeStay-inspired, Rentals-only per F57) */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0b1f3a] via-[#102a4c] to-[#173a66] text-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-slate-200">
              Joka, Kolkata Residential Pilot
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">
              Stress-Free Apartment Management.{" "}
              <span className="font-serif italic font-normal text-sky-200">
                Verified Local Care.
              </span>
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-200">
              Built for absentee apartment owners and verified tenants. Every inspection, tenancy,
              repair approval, and rent entry is tracked in one auditable operational core.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href="/rent-out"
                className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#0b1f3a] shadow-sm hover:bg-slate-100"
              >
                Request Owner Onboarding
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/rentals"
                className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20"
              >
                Browse Approved Rentals
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose Us (4-column grid) */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">
            Operational Discipline
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Reliable. Accountable. Transparent.
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
            Every property is governed by explicit approvals, private document custody, and
            verifiable service records.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#f4f7fb] text-[#0b1f3a]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5-Step Process (BrightBuild-inspired) */}
      <section className="border-y border-slate-200 bg-[#f4f7fb] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">
              Our Process
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              From Enquiry to Managed Tenancy
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-5">
            {PROCESS_STEPS.map((s) => (
              <div key={s.step} className="rounded-xl border border-slate-200 bg-white p-5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#0b1f3a] text-sm font-bold text-white">
                  {s.step}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
