import type { Metadata } from "next";
import { OwnerContact } from "@/components/home/OwnerContact";
import { FaqList } from "@/components/ui/FaqList";
import { JsonLd } from "@/components/ui/JsonLd";
import { PageHero } from "@/components/ui/PageHero";
import { Section } from "@/components/ui/Section";
import { OWNER_FAQS, RENTER_FAQS } from "@/content/faqs";
import { faqPage } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Renting and property management questions, Joka, Kolkata",
  description: "Straight answers on fees, tenants, rent, repairs, papers and gated community rules for flats in Joka, Kolkata.",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  return (
    <>
      <JsonLd data={faqPage([...OWNER_FAQS, ...RENTER_FAQS])} />
      <PageHero path="/faq" title="Your questions, answered" intro="What owners and renters in Joka ask before they start: fees, empty flats, tenants, rent, repairs and papers." image="/images/key-cabinet.webp" alt="Labelled flat keys kept in a cabinet" />
      <Section title="For flat owners"><FaqList items={OWNER_FAQS} /></Section>
      <Section dark title="For renters"><FaqList items={RENTER_FAQS} /></Section>
      <OwnerContact />
    </>
  );
}
