import type { Metadata } from "next";
import { OwnerContact } from "@/components/home/OwnerContact";
import { SECTION } from "@/components/kit/site";
import { FaqList } from "@/components/ui/FaqList";
import { JsonLd } from "@/components/ui/JsonLd";
import { OWNER_FAQS, RENTER_FAQS } from "@/content/faqs";
import { faqPage } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Questions about renting and property management in Joka",
  description: "Straight answers on fees, tenants, rent, repairs, papers and gated community rules for flats in Joka, Kolkata.",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  return (
    <>
      <JsonLd data={faqPage([...OWNER_FAQS, ...RENTER_FAQS])} />
      <div className={`${SECTION} max-w-[860px]`}>
        <h1 className="text-4xl font-medium leading-tight">Questions about renting and managing flats in Joka</h1>
        <h2 className="mb-4 mt-12 text-2xl font-medium">For flat owners</h2>
        <FaqList items={OWNER_FAQS} />
        <h2 className="mb-4 mt-12 text-2xl font-medium">For renters</h2>
        <FaqList items={RENTER_FAQS} />
      </div>
      <OwnerContact />
    </>
  );
}
