import { EnquiryForm } from "@/components/forms/EnquiryForm";

export default function VendorRegistrationPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Vendor Empanelment</h1>
      <p className="mt-2 mb-8 text-sm text-slate-600">
        Register your plumbing, electrical, carpentry, painting, or appliance maintenance team for
        verified work orders in Joka, Kolkata.
      </p>
      <EnquiryForm
        source="website_vendor"
        intent="vendor_empanelment"
        title="Vendor Application"
        subtitle="All vendors undergo verification and quality-assurance onboarding before dispatch."
      />
    </div>
  );
}
