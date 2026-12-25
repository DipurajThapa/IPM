import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { FeaturedRentals } from "@/components/home/FeaturedRentals";
import { Hero } from "@/components/home/Hero";
import { GuideCards, HowItWorks, Services, Worries } from "@/components/home/HomeSections";
import { OwnerContact } from "@/components/home/OwnerContact";
import { SampleReport } from "@/components/home/SampleReport";
import { BTN } from "@/components/kit/site";
import { FaqList } from "@/components/ui/FaqList";
import { JsonLd } from "@/components/ui/JsonLd";
import { Section } from "@/components/ui/Section";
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
      <Section title="Flats for rent in Joka, ready to visit" lead="1, 2 and 3 BHK homes in gated communities, with rent and deposit shown.">
        <FeaturedRentals />
        <p className="mt-10 text-center"><Link href="/rentals" className={BTN}><Building2 aria-hidden="true" />See all flats for rent</Link></p>
      </Section>
      <Services />
      <HowItWorks />
      <Section tint title="One clear report, every month" lead="Rent, visits, repairs and your next decision on one page. If something is urgent, we ring you first.">
        <SampleReport />
      </Section>
      <GuideCards />
      <Worries />
      <Section title="Questions owners ask"><FaqList items={OWNER_FAQS} /></Section>
      <OwnerContact />
    </>
  );
}
