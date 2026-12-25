import type { Metadata } from "next";
import { EnquiryForm } from "@/components/forms/EnquiryForm";

export const metadata: Metadata = { title: "Work with Ibhan as a vendor", alternates: { canonical: "/vendor-registration" } };

export default function VendorRegistrationPage() {
  return (
    <section className="bg-leaf">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:py-20">
        <div>
          <h1 className="text-[42px] font-bold leading-[1.05] lg:text-6xl">Do repair work with Ibhan in Joka</h1>
          <p className="mt-5 max-w-[50ch] text-lg text-muted">
            We need plumbers, electricians, carpenters, painters and appliance technicians. We check your papers first, then
            send you jobs with a written scope.
          </p>
        </div>
        <EnquiryForm source="website_vendor" intent="vendor_empanelment" title="Tell us about your work" subtitle="Leave a phone number so we can call you." notesLabel="Your trade and experience" notesPlaceholder="Plumbing, 8 years, based near Thakurpukur" />
      </div>
    </section>
  );
}
