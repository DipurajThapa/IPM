import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardCheck, FileText, Home, Key, Wrench } from "lucide-react";

const SERVICES = [
  {
    icon: Home,
    title: "Tenant placement",
    desc: "Listing, accompanied visits, police verification, and a registered agreement.",
  },
  {
    icon: FileText,
    title: "Rent and statements",
    desc: "Tracked by UPI or bank transfer and reported monthly on one clear page.",
  },
  {
    icon: Wrench,
    title: "Repairs and upkeep",
    desc: "Acknowledged promptly, approved within your limit, and closed with photos.",
  },
  {
    icon: ClipboardCheck,
    title: "Planned inspections",
    desc: "Scheduled condition visits with room-by-room notes and defect tracking.",
  },
  {
    icon: CheckCircle2,
    title: "Agreements and renewals",
    desc: "Authority verified up front and renewals prepared ahead of expiry.",
  },
  {
    icon: Key,
    title: "Move-in and move-out",
    desc: "Keys handed over in person with signed condition photos on both sides.",
  },
];

const STANDARDS = [
  { figure: "2 hrs", label: "target to acknowledge requests" },
  { figure: "2", label: "planned inspections a year" },
  { figure: "1", label: "named contact for every home" },
  { figure: "7 days", label: "welcome check after move-in" },
];

const STEPS = [
  {
    num: "01",
    title: "Talk to us",
    desc: "Share your flat details and management goals privately.",
  },
  {
    num: "02",
    title: "We assess",
    desc: "Ownership authority is verified and a condition baseline is recorded.",
  },
  {
    num: "03",
    title: "We take over",
    desc: "Tenant placement, rent tracking, and vendor repairs run through one desk.",
  },
  {
    num: "04",
    title: "You get the statement",
    desc: "One clear monthly statement with reconciled figures and job photos.",
  },
];

export default function HomePage() {
  return (
    <div>
      {/* 1. Hero (Deep Plaster #262924) */}
      <section className="bg-[#262924] text-[#F5F3EE]">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B8BDB3]">
              Property management, Joka and South Kolkata
            </p>
            <h1 className="mt-3 text-[38px] font-bold leading-[1.15] tracking-[-0.02em] text-[#F5F3EE] lg:text-[52px]">
              Your home, looked after. Every detail, already handled.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#B8BDB3]">
              One named contact, a monthly statement with photos, and repairs closed with verified
              quality, whether you live next door or abroad.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href="/rent-out"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4943A] px-5 py-2.5 text-sm font-semibold text-[#1E211D] transition-colors duration-150 hover:bg-[#C0822D]"
              >
                Request owner onboarding
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/rentals"
                className="inline-flex min-h-[44px] items-center rounded-lg border border-[#7A8175] px-5 py-2.5 text-sm font-semibold text-[#F5F3EE] transition-colors duration-150 hover:bg-[#2F332D]"
              >
                See approved rentals
              </Link>
            </div>
          </div>

          {/* Quiet Entrance Photo + Attentive Host Proof Card */}
          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-xl border border-[#444A41] bg-[#2F332D] shadow-[0_6px_16px_rgba(38,41,36,0.2)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/hero-entrance.jpg"
                alt="Symmetrical entrance of a quiet residential apartment building in South Kolkata with natural stone steps, trimmed hedges, and one lit window."
                className="h-72 w-full object-cover sm:h-80"
              />
              <div className="p-5">
                <div className="rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-4 text-[#1E211D]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5C635A]">
                      Recent work order · Joka Greens
                    </p>
                    <span className="rounded-full bg-[#ECF2EE] px-2.5 py-0.5 text-xs font-semibold text-[#2F6248]">
                      ✓ Handled
                    </span>
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-[#262924]">
                    Kitchen tap repaired and tested
                  </h2>
                  <div className="mt-2 flex items-center justify-between border-t border-[#DDD9D0] pt-2 text-xs text-[#5C635A]">
                    <span>Independent quality check passed · 2 photos attached</span>
                    <span className="font-figures font-semibold text-[#262924]">₹1,850.00</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Services (Warm Linen #F5F3EE) */}
      <section className="bg-[#F5F3EE] py-14 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
            What we handle
          </p>
          <h2 className="mt-2 max-w-xl text-3xl font-semibold tracking-[-0.015em] text-[#262924] lg:text-[40px] lg:leading-[1.15]">
            Everything between the owner and the front door.
          </h2>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map((svc) => {
              const Icon = svc.icon;
              return (
                <div
                  key={svc.title}
                  className="rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-6 shadow-[0_1px_2px_rgba(38,41,36,0.05)] transition-shadow duration-150 hover:shadow-[0_6px_16px_rgba(38,41,36,0.08)]"
                >
                  <Icon className="h-6 w-6 text-[#5B7186]" strokeWidth={1.75} aria-hidden="true" />
                  <h3 className="mt-4 text-lg font-semibold text-[#262924]">{svc.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">{svc.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Numbers Band (Deep Plaster #262924) */}
      <section className="bg-[#262924] py-14 text-[#F5F3EE] lg:py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STANDARDS.map((item) => (
              <div key={item.label}>
                <p className="font-figures text-4xl font-semibold text-[#F5F3EE] lg:text-[48px]">
                  {item.figure}
                </p>
                <p className="mt-2 text-sm text-[#B8BDB3]">{item.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 text-xs text-[#B8BDB3]">
            Proposed pilot service standards for Joka, Kolkata. Confirmed per management agreement.
          </p>
        </div>
      </section>

      {/* 4. How It Works (Pure White #FFFFFF) */}
      <section className="bg-[#FFFFFF] py-14 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
            How it works
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.015em] text-[#262924] lg:text-[40px]">
            A clear process, with every record kept.
          </h2>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div
                key={s.num}
                className="rounded-xl border border-[#DDD9D0] bg-[#F5F3EE] p-6"
              >
                <span className="font-figures text-sm font-semibold text-[#5B7186]">
                  {s.num}
                </span>
                <h3 className="mt-3 text-lg font-semibold text-[#262924]">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">{s.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <figure className="overflow-hidden rounded-xl border border-[#DDD9D0] bg-[#F5F3EE]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/living-room.jpg"
                alt="Move-in-ready apartment living room with warm oak flooring, linen curtains, and soft morning window light."
                className="h-64 w-full object-cover"
              />
              <figcaption className="p-4 text-sm text-[#5C635A]">
                Move-in-ready condition verified before every handover.
              </figcaption>
            </figure>
            <figure className="overflow-hidden rounded-xl border border-[#DDD9D0] bg-[#F5F3EE]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/lobby-detail.jpg"
                alt="Apartment doorway with a natural timber door, brushed brass handle, matte plaster wall, and soft ambient sconce light."
                className="h-64 w-full object-cover"
              />
              <figcaption className="p-4 text-sm text-[#5C635A]">
                Key custody, planned inspections, and documented repairs.
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* 5. Closing CTA Band (Deep Slate #3D5266) */}
      <section className="bg-[#3D5266] py-14 text-[#F5F3EE]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-semibold text-[#F5F3EE] lg:text-3xl">
              Ready to hand it over?
            </h2>
            <p className="mt-1.5 text-sm text-[#EEF1F4]">
              Tell us about your apartment in Joka. A named person will review and reply.
            </p>
          </div>
          <Link
            href="/rent-out"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg bg-[#D4943A] px-5 py-2.5 text-sm font-semibold text-[#1E211D] transition-colors duration-150 hover:bg-[#C0822D]"
          >
            List your flat
          </Link>
        </div>
      </section>
    </div>
  );
}
