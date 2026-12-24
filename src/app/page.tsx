import Link from "next/link";
import { ArrowRight, CheckCircle2, MapPin } from "lucide-react";
import { HeroOwnerForm } from "@/components/home/HeroOwnerForm";
import { ExpandableServices } from "@/components/home/ExpandableServices";
import { FeaturedRentals } from "@/components/home/FeaturedRentals";
import { HowItWorksTabs } from "@/components/home/HowItWorksTabs";
import { NewsletterSection } from "@/components/home/NewsletterSection";

const JOKA_COMPLEXES = [
  {
    name: "Godrej Seven",
    location: "Diamond Harbour Road, Joka",
    status: "Active Coverage",
    active: true,
    image: "/images/hero-entrance.jpg",
    services: "Property Management, Rental Placement, Maintenance Coordination",
  },
  {
    name: "102",
    location: "Diamond Harbour Road, Joka",
    status: "Active Coverage",
    active: true,
    image: "/images/lobby-detail.jpg",
    services: "Property Management, Rental Placement, Tenant Support",
  },
  {
    name: "DTC",
    location: "Joka, South Kolkata",
    status: "Onboarding Open",
    active: false,
    image: "/images/living-room.jpg",
    services: "Owner Onboarding, Rental Placement, Planned Inspections",
  },
];

// Kept empty until verified customer testimonials are approved for publication.
const VERIFIED_TESTIMONIALS: Array<{ quote: string; author: string; role: string }> = [];

export default function HomePage() {
  return (
    <div>
      {/* 2. Hero Section (2-Column: Value Proposition + Owner Lead Form) */}
      <section className="relative overflow-hidden bg-[#262924] text-[#F5F3EE]">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4943A]">
              Residential Property Management in Joka, Kolkata
            </p>
            <h1 className="mt-3 text-[36px] font-bold leading-[1.12] tracking-[-0.02em] text-[#F5F3EE] lg:text-[50px]">
              Your property. Our responsibility.
            </h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-[#B8BDB3]">
              Professional property management and verified apartment rentals in Joka. One named
              contact, clear monthly statements, and vetted repairs.
            </p>

            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#F5F3EE]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#D4943A]" aria-hidden="true" />
                Joka local desk
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#D4943A]" aria-hidden="true" />
                Verified tenants &amp; owners
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#D4943A]" aria-hidden="true" />
                Transparent monthly statements
              </span>
            </div>

            <div className="mt-8 overflow-hidden rounded-xl border border-[#444A41] shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/hero-entrance.jpg"
                alt="Modern residential apartment complex in Joka, South Kolkata"
                className="aspect-[16/8] w-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-5">
            <HeroOwnerForm />
          </div>
        </div>
      </section>

      {/* 3. Dedicated User Journeys */}
      <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-18">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="group overflow-hidden rounded-2xl border border-[#DDD9D0] bg-[#FFFFFF] shadow-sm">
            <div className="aspect-[16/9] overflow-hidden bg-[#EAE6DD]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/lobby-detail.jpg"
                alt="Well-maintained residential apartment interior for property owners"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </div>
            <div className="p-6 sm:p-7">
              <h2 className="text-xl font-bold text-[#262924]">I own a property</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">
                Find professional support for managing, inspecting, and renting out your apartment in
                Joka.
              </p>
              <Link
                href="/property-management"
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#262924] hover:text-[#D4943A]"
              >
                Explore property management
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="group overflow-hidden rounded-2xl border border-[#DDD9D0] bg-[#FFFFFF] shadow-sm">
            <div className="aspect-[16/9] overflow-hidden bg-[#EAE6DD]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/living-room.jpg"
                alt="Sunlit residential apartment living room in Joka for rental seekers"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </div>
            <div className="p-6 sm:p-7">
              <h2 className="text-xl font-bold text-[#262924]">I&apos;m looking for a home</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">
                Explore verified rental apartments in Joka and schedule accompanied property visits.
              </p>
              <Link
                href="/rentals"
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#262924] hover:text-[#D4943A]"
              >
                Explore rental properties
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Residential Complexes We Serve */}
      <section className="border-y border-[#DDD9D0] bg-[#EAE6DD] py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
              Operational Coverage
            </p>
            <h2 className="mt-1.5 text-2xl font-bold text-[#262924] lg:text-[32px]">
              Residential complexes we serve in Joka
            </h2>
            <p className="mt-2 text-sm text-[#5C635A]">
              We concentrate on select Joka developments so our on-ground team can deliver prompt
              visits, inspections, and vendor follow-through.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {JOKA_COMPLEXES.map((c) => (
              <article
                key={c.name}
                className="overflow-hidden rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] shadow-sm"
              >
                <div className="relative aspect-[16/10] bg-[#EAE6DD]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={c.image}
                    alt={`${c.name} residential complex in ${c.location}`}
                    className="h-full w-full object-cover"
                  />
                  <span
                    className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold ${
                      c.active
                        ? "bg-[#ECF2EE] text-[#2F6248]"
                        : "bg-[#FAF2EA] text-[#7A4B0E]"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-bold text-[#262924]">{c.name}</h3>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#5C635A]">
                    <MapPin className="h-3.5 w-3.5 text-[#5B7186]" aria-hidden="true" />
                    {c.location}
                  </p>
                  <p className="mt-3 text-xs leading-relaxed text-[#5C635A]">
                    <span className="font-semibold text-[#1E211D]">Services:</span> {c.services}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Our Services (Expandable Interactive Cards) */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
            Our Services
          </p>
          <h2 className="mt-1.5 text-2xl font-bold text-[#262924] lg:text-[32px]">
            Select a service to view activities and benefits
          </h2>
        </div>
        <div className="mt-8">
          <ExpandableServices />
        </div>
      </section>

      {/* 6. Featured Rental Properties (Up to 6 Redacted D34 Cards) */}
      <section className="border-t border-[#DDD9D0] bg-[#FFFFFF]/60 py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <FeaturedRentals />
        </div>
      </section>

      {/* 7. How It Works (Dual-Audience Interactive Switcher) */}
      <section className="border-t border-[#DDD9D0] bg-[#F5F3EE] py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <HowItWorksTabs />
        </div>
      </section>

      {/* 8. Testimonials (Rendered only when verified testimonials exist) */}
      {VERIFIED_TESTIMONIALS.length > 0 ? (
        <section className="border-t border-[#DDD9D0] bg-[#FFFFFF] py-16">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <h2 className="text-2xl font-bold text-[#262924]">Client Testimonials</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {VERIFIED_TESTIMONIALS.map((t) => (
                <blockquote key={t.author} className="rounded-xl border border-[#DDD9D0] p-6">
                  <p className="text-sm text-[#1E211D]">{t.quote}</p>
                  <footer className="mt-4 text-xs font-semibold text-[#5C635A]">
                    {t.author} · {t.role}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* 9. Newsletter Subscription */}
      <NewsletterSection />
    </div>
  );
}
