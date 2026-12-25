"use client";

import { useState } from "react";
import { OffersTick } from "@/components/forms/OffersTick";
import { submitLead } from "@/components/forms/lead";
import { optional, text } from "@/components/kit/api";
import { Field, Pick, Words } from "@/components/kit/ui";
import { SITE } from "@/config/site";

interface EnquiryFormProps {
  source: "website_owner" | "website_tenant" | "website_vendor" | "website_contact";
  intent: "owner_management" | "rent_out" | "tenant_enquiry" | "vendor_empanelment" | "general";
  title: string;
  subtitle: string;
  showPropertySummary?: boolean;
  notesLabel?: string;
  notesPlaceholder?: string;
}

function readNeeds(d: FormData) {
  return { bhk: Number(d.get("bhk")) || undefined, maxRentInr: Math.round(Number(d.get("budget"))) || undefined, moveIn: optional(d, "moveIn"), place: optional(d, "locality") };
}

const NeedFields = () => (
  <>
    <Pick label="Size" name="bhk" options={[["", "Any size"], ...[1, 2, 3, 4].map((n) => [n, `${n} BHK`] as const)]} />
    <Field label="Rent up to, ₹ a month" name="budget" type="number" min={1000} max={10_000_000} placeholder="22000" />
    <Field label="Move-in date" name="moveIn" type="date" />
  </>
);

export function EnquiryForm({ source, intent, title, subtitle, showPropertySummary, notesLabel = "Notes", notesPlaceholder = "When is a good time to call? Anything else we should know?" }: EnquiryFormProps) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const renter = intent === "tenant_enquiry";

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setSending(true);
    setError("");
    const result = await submitLead({
      idempotencyKey, source, intent, fullName: text(d, "fullName"), email: text(d, "email") || null, phone: text(d, "phone") || null,
      locality: text(d, "locality") || null, propertySummary: text(d, "propertySummary") || null, notes: text(d, "notes") || null,
      needs: renter ? readNeeds(d) : undefined, offers: d.get("offers") === "on", consentGiven: d.get("consent") === "on",
    });
    setSending(false);
    if (result.ok) setSent(true);
    else setError(result.message);
  }

  if (sent) {
    return (
      <div role="status" className="self-start rounded-lg border border-line bg-white p-6 sm:p-9">
        <h2 className="text-2xl font-bold">Enquiry Received</h2>
        <p className="mt-2">We will call you during office hours, {SITE.hours}.</p>
      </div>
    );
  }
  return (
    <form onSubmit={send} noValidate className="self-start rounded-lg border border-line bg-white p-6 sm:p-9">
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-2 text-muted">{subtitle}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Field label="Your name" name="fullName" id="fullName" required autoComplete="name" className="sm:col-span-2" />
        <Field label="Phone or WhatsApp" name="phone" id="phone" type="tel" autoComplete="tel" placeholder="+91" />
        <Field label="Email" name="email" id="email" type="email" autoComplete="email" placeholder="name@example.com" />
        {renter ? <NeedFields /> : null}
        <Field label="Complex or area" name="locality" id="locality" defaultValue="Joka, Kolkata" className={renter ? "" : "sm:col-span-2"} />
        {showPropertySummary ? <Field label="About the flat" name="propertySummary" id="propertySummary" placeholder="2 BHK, semi-furnished, empty since March" className="sm:col-span-2" /> : null}
        <Words label={notesLabel} name="notes" id="notes" placeholder={notesPlaceholder} className="sm:col-span-2" />
        <label className="flex items-start gap-2.5 text-sm text-muted sm:col-span-2">
          <input id="consent" name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
          Ibhan may store these details and contact me about this enquiry.
        </label>
        {renter ? <OffersTick className="sm:col-span-2" /> : null}
      </div>
      {error ? <div role="alert" className="mt-5 rounded-md bg-[#F8ECEB] px-4 py-3 text-[#92352C]"><p className="font-bold">Submission Failed</p><p>{error}</p></div> : null}
      <button type="submit" disabled={sending} className="mt-6 min-h-[52px] w-full rounded-md bg-brass px-5 text-base font-semibold text-ink hover:bg-brass-dark disabled:opacity-60">
        {sending ? "Sending" : "Send request"}
      </button>
    </form>
  );
}
