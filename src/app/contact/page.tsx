import { EnquiryForm } from "@/components/forms/EnquiryForm";

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Contact IPM</h1>
      <p className="mt-2 mb-8 text-sm text-slate-600">
        Serving residential apartment complexes in Joka, Kolkata. Hours: Mon–Sat, 9:30 AM – 6:30 PM IST.
      </p>
      <EnquiryForm
        source="website_contact"
        intent="general"
        title="Send an Enquiry"
        subtitle="We respond to all owner, tenant, and partner enquiries within one business day."
      />
    </div>
  );
}
