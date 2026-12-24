import { EnquiryForm } from "@/components/forms/EnquiryForm";

export default function RentOutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#5C635A]">
          Owner Onboarding
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
          List Your Apartment Privately
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Your exact unit number and ownership documents remain private. We verify authority and
          complete a readiness inspection before publishing any redacted rental listing.
        </p>
      </div>

      <EnquiryForm
        source="website_owner"
        intent="rent_out"
        title="Property Management & Rental Intake"
        subtitle="Provide at least an email or phone number so our Joka operator can schedule an assessment."
        showPropertySummary
      />
    </div>
  );
}
