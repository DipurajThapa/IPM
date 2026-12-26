import type { Metadata } from "next";
import { Wrench } from "lucide-react";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { BTN } from "@/components/kit/site";
import { PageHero } from "@/components/ui/PageHero";
import { Section } from "@/components/ui/Section";

export const metadata: Metadata = { title: "Repair and maintenance work in Joka for local tradespeople", description: "Plumbers, electricians, carpenters and painters in Joka, Kolkata: register to take repair jobs with Ibhan.", alternates: { canonical: "/vendor-registration" } };

export default function VendorRegistrationPage() {
  return (
    <>
      <PageHero path="/vendor-registration" title="Get repair and maintenance jobs in Joka" intro="Plumbers, electricians, carpenters, painters and appliance technicians: join us. We check your papers first, then send you jobs with the work written down." image="/images/sink-repair.webp" alt="Plumber repairing a kitchen sink">
        <a href="#join" className={BTN}><Wrench aria-hidden="true" />Join as a tradesperson</a>
      </PageHero>
      <Section id="join">
        <EnquiryForm source="website_vendor" intent="vendor_empanelment" title="Tell us about your work" subtitle="Leave a phone number so we can call you." notesLabel="Your trade and experience" notesPlaceholder="Plumbing, 8 years, based near Thakurpukur" />
      </Section>
    </>
  );
}
