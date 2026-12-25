import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FeaturedRentals } from "@/components/home/FeaturedRentals";
import { Hero } from "@/components/home/Hero";
import { GuideCards, HowItWorks, Services, Worries } from "@/components/home/HomeSections";
import { OwnerContact } from "@/components/home/OwnerContact";
import { SampleReport } from "@/components/home/SampleReport";
import { H2, PILL, SECTION } from "@/components/kit/site";
import { FaqList } from "@/components/ui/FaqList";
import { JsonLd } from "@/components/ui/JsonLd";
import { OWNER_FAQS } from "@/content/faqs";
import { faqPage } from "@/lib/seo";

// Listings come from the database, so the page is built on each visit.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function HomePage() {
  return (
    <>
      <JsonLd data={faqPage(OWNER_FAQS)} />
      <Hero />
      <Services />

      <section className={SECTION}>
        <h2 className={H2}>Flats you can rent now</h2>
        <div className="mt-12"><FeaturedRentals /></div>
        <p className="mt-10 text-center"><Link href="/rentals" className={PILL}>See all flats</Link></p>
      </section>

      <HowItWorks />

      <section className={SECTION}>
        <h2 className={H2}>One report a month. No chasing.</h2>
        <p className="mx-auto mt-4 max-w-[60ch] text-center text-muted">
          It lists the rent, the visit, the repairs and what needs your decision next. If something urgent happens, we ring you first.
        </p>
        <div className="mx-auto mt-10 max-w-[760px]"><SampleReport /></div>
      </section>

      <GuideCards />

      <section className={`${SECTION} grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-14`}>
        <div className="relative min-h-[260px] overflow-hidden rounded-lg">
          <Image src="/images/society-gate.webp" alt="Woman holding flat keys talking with a security guard at a society gate" fill sizes="(max-width: 1023px) 100vw, 500px" className="object-cover" />
        </div>
        <div>
          <h2 className="mb-6 text-3xl font-medium">Questions owners ask</h2>
          <FaqList items={OWNER_FAQS} />
        </div>
      </section>

      <Worries />
      <OwnerContact />
    </>
  );
}
