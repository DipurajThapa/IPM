import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";

const GUIDES = [
  {
    category: "For Property Owners",
    title: "Managing a Joka apartment while living outside Kolkata",
    summary:
      "How to structure ownership verification, inspection cadence, and pre-approved maintenance limits so your flat stays protected year-round.",
    readTime: "4 min read",
    ctaHref: "/property-management",
    ctaLabel: "Explore property management",
  },
  {
    category: "For Rental Seekers",
    title: "What to check before renting in Godrej Seven, 102, or DTC",
    summary:
      "A practical checklist covering society move-in rules, furnishing verification, metro connectivity to Joka, and written deposit handover records.",
    readTime: "3 min read",
    ctaHref: "/rentals",
    ctaLabel: "Browse available rentals",
  },
  {
    category: "Maintenance & Upkeep",
    title: "Pre-monsoon apartment inspection checklist for South Kolkata",
    summary:
      "Key checks for balcony drainage, window seals, electrical earthing, and AC servicing before the Bengal monsoon arrives.",
    readTime: "5 min read",
    ctaHref: "/rent-out",
    ctaLabel: "Schedule a property review",
  },
];

export default function BlogPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-20">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C635A]">
          Blog &amp; Joka Guides
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[#262924] lg:text-4xl">
          Practical notes on Joka renting and apartment care
        </h1>
        <p className="mt-3 text-base text-[#5C635A]">
          Field-tested checklists and local insights for apartment owners and residents across Joka.
        </p>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {GUIDES.map((guide) => (
          <article
            key={guide.title}
            className="flex flex-col justify-between rounded-xl border border-[#DDD9D0] bg-[#FFFFFF] p-6 shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[#5B7186]">
                <span>{guide.category}</span>
                <span>{guide.readTime}</span>
              </div>
              <h2 className="mt-3 text-lg font-semibold leading-snug text-[#262924]">
                {guide.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5C635A]">{guide.summary}</p>
            </div>
            <Link
              href={guide.ctaHref}
              className="mt-6 inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-[#262924] hover:text-[#D4943A]"
            >
              <BookOpen className="h-4 w-4 text-[#5B7186]" aria-hidden="true" />
              {guide.ctaLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
