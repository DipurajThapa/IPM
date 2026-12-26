import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { FeaturedRentals } from "@/components/home/FeaturedRentals";
import { Hero } from "@/components/home/Hero";
import { GuideCards, HowItWorks, OwnerStory, Services } from "@/components/home/HomeSections";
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
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  description: "1, 2 and 3 BHK flats for rent in Joka, Kolkata, with rent and deposit shown. Owners and NRIs: we find tenants, follow up rent and look after your flat.",
};

export default function HomePage() {
  return (
    <>
      <JsonLd data={faqPage(OWNER_FAQS)} />
      <Hero />
      <Section title="Flats for rent in Joka, ready to visit" lead="Looking for a home? See rent and deposit for 1, 2 and 3 BHK flats before you spend an afternoon on a visit."
        action={<Link href="/rentals" className={BTN}><Building2 aria-hidden="true" />See all flats for rent</Link>}>
        <FeaturedRentals />
      </Section>
      <OwnerStory />
      <Services />
      <HowItWorks />
      <Section tint title="One clear report, every month" lead="Rent, visits, repairs and your next decision on one page. If something is urgent, we ring you first.">
        <SampleReport />
      </Section>
      <GuideCards />
      <Section title="Questions owners ask"><FaqList items={OWNER_FAQS} /></Section>
      <OwnerContact />
    </>
  );
}
