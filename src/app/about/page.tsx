import Link from "next/link";
import { ArrowRight, CheckCircle2, MapPin, ShieldCheck } from "lucide-react";

const PRINCIPLES = [
  {
    title: "Local Joka presence",
    desc: "Our team operates directly along Diamond Harbour Road, covering Godrej Seven, 102, and DTC with in-person inspections and accompanied visits.",
  },
  {
    title: "Verified authority and privacy",
    desc: "Every owner agreement is authority-checked, every tenant verification is consent-based, and public listings never expose confidential flat or owner details.",
  },
  {
    title: "Accountable maintenance and reporting",
    desc: "Repairs are approved within owner-defined limits, checked independently with completion photos, and reconciled on one monthly statement.",
  },
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-20">
      <div className="grid items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
            About Ibhan Property Management
          </p>
          <h1 className="mt-2 text-3xl font-bold leading-tight text-[#262924] lg:text-4xl">
            Focused residential property care for Joka, South Kolkata
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#5C635A]">
            Ibhan Property Management was built to solve a practical problem for apartment owners and
            residents in Joka: reliable day-to-day property care without informal guesswork,
            unverified visits, or unclear repair billing.
          </p>
          <p className="mt-3 text-base leading-relaxed text-[#5C635A]">
            Whether you live in another city, abroad, or across Kolkata, we act as one accountable
            desk covering tenant placement, rent reconciliation, planned inspections, and vetted
            maintenance.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/rent-out"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4943A] px-5 py-2.5 text-sm font-semibold text-[#1E211D] hover:bg-[#C0822D]"
            >
              Manage my property
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/rentals"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#262924] px-5 py-2.5 text-sm font-semibold text-[#262924] hover:bg-[#EAE6DD]"
            >
              Explore Joka rentals
            </Link>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#DDD9D0] bg-[#FFFFFF] shadow-sm lg:col-span-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/lobby-detail.jpg"
            alt="Ibhan managed apartment lobby in Joka"
            className="aspect-[4/3] w-full object-cover"
          />
          <div className="flex items-center gap-2 border-t border-[#EAE6DD] px-5 py-3 text-xs text-[#5C635A]">
            <MapPin className="h-4 w-4 text-[#5B7186]" aria-hidden="true" />
            <span>Serving Diamond Harbour Road, Joka (Kolkata 700104)</span>
          </div>
        </div>
      </div>

      <div className="mt-14 grid gap-6 md:grid-cols-3">
        {PRINCIPLES.map((item) => (
          <div key={item.title} className="rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-6">
            <ShieldCheck className="h-6 w-6 text-[#5B7186]" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold text-[#262924]">{item.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">{item.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-12 rounded-2xl border border-[#DDD9D0] bg-[#EAE6DD] p-8">
        <h2 className="text-xl font-bold text-[#262924]">Direct-to-owner financial clarity</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#5C635A]">
          Rent and security deposits are received directly by the property owner. Ibhan tracks
          payment evidence, coordinates approved repairs, and publishes a clear monthly statement.
        </p>
        <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-[#1E211D]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-[#3D7A5A]" aria-hidden="true" />
            No hidden markups on repairs
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-[#3D7A5A]" aria-hidden="true" />
            Documented move-in and move-out handovers
          </span>
        </div>
      </div>
    </div>
  );
}
