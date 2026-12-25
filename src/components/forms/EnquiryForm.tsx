"use client";

import { useState } from "react";
import { Chips, FlatFacts, FURNISHED, SIZE_CHOICES, flatFacts } from "@/components/forms/Chips";
import { OffersTick } from "@/components/forms/OffersTick";
import { submitLead } from "@/components/forms/lead";
import { optional, text } from "@/components/kit/api";
import { Field, Words } from "@/components/kit/ui";
import { AMENITIES, AMENITY_KEYS, type Amenity } from "@/config/amenities";
import { COMPLEXES, SITE } from "@/config/site";

interface EnquiryFormProps {
  source: "website_owner" | "website_tenant" | "website_vendor" | "website_contact";
  intent: "owner_management" | "rent_out" | "tenant_enquiry" | "vendor_empanelment" | "general";
  title: string;
  subtitle: string;
  showPropertySummary?: boolean;
  notesLabel?: string;
  notesPlaceholder?: string;
  chosen?: Chosen;
}

type Chosen = { bhk?: string; maxRentInr?: string; furnishing?: string; complex?: string; has?: string | string[] };

const BUDGETS = [15000, 20000, 25000, 30000, 40000].map((n) => [n, `₹${n.toLocaleString("en-IN")}`] as const);

function readNeeds(d: FormData) {
  const amenities = d.getAll("has").map(String).filter((k): k is Amenity => AMENITY_KEYS.includes(k as Amenity));
  return {
    bhk: Number(d.get("bhk")) || undefined, maxRentInr: Number(d.get("budget")) || undefined, moveIn: optional(d, "moveIn"),
    place: optional(d, "locality"), furnishing: (optional(d, "furnishing") as "unfurnished" | "semi_furnished" | "fully_furnished" | undefined), amenities: amenities.length ? amenities : undefined,
  };
}

/** Starts with whatever the visitor already chose in the search, so they do not choose it twice. */
const NeedFields = ({ chosen }: { chosen: Chosen }) => (
  <div className="grid gap-4 sm:col-span-2">
    <Chips legend="Size" name="bhk" options={SIZE_CHOICES} value={chosen.bhk} />
    <Chips legend="Rent up to, a month" name="budget" options={BUDGETS} value={chosen.maxRentInr} />
    <Chips legend="Community" name="locality" options={COMPLEXES} value={chosen.complex} />
    <Chips legend="Furnishing" name="furnishing" options={FURNISHED} value={chosen.furnishing} />
    <Chips legend="Moving in" name="moveIn" options={["Right away", "Within a month", "In 2 to 3 months", "Later"]} />
    <details open={Boolean(chosen.has)}>
      <summary className="flex min-h-[44px] w-fit cursor-pointer items-center text-[15px] font-semibold underline underline-offset-4">Add things you must have</summary>
      <Chips legend="Must have" name="has" many options={Object.entries(AMENITIES)} value={chosen.has} className="mt-2" />
    </details>
  </div>
);

export function EnquiryForm({ source, intent, title, subtitle, showPropertySummary, notesLabel = "Notes", notesPlaceholder = "When is a good time to call? Anything else we should know?", chosen = {} }: EnquiryFormProps) {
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
      locality: text(d, "locality") || "Joka, Kolkata", propertySummary: [...flatFacts(d), text(d, "propertySummary")].filter(Boolean).join(". ").slice(0, 500) || null, notes: text(d, "notes") || null,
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
        {renter ? <NeedFields chosen={chosen} /> : <Field label="Complex or area" name="locality" id="locality" defaultValue="Joka, Kolkata" className="sm:col-span-2" />}
        {showPropertySummary ? <FlatFacts className="sm:col-span-2" /> : null}
        {showPropertySummary ? <Field label="Anything else about the flat" name="propertySummary" id="propertySummary" placeholder="Third floor, one parking space, empty since March" className="sm:col-span-2" /> : null}
        <Words label={notesLabel} name="notes" id="notes" placeholder={notesPlaceholder} className="sm:col-span-2" />
        <label className="flex items-start gap-2.5 text-sm text-muted sm:col-span-2">
          <input id="consent" name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
          Ibhan may store these details and contact me about this enquiry.
        </label>
        {renter ? <OffersTick className="sm:col-span-2" /> : null}
      </div>
      {error ? <div role="alert" className="mt-5 rounded-md bg-[#F8ECEB] px-4 py-3 text-[#92352C]"><p className="font-bold">Submission Failed</p><p>{error}</p></div> : null}
      <button type="submit" disabled={sending} className="mt-6 min-h-[52px] w-full rounded-full bg-ink px-5 text-base font-semibold text-white hover:bg-black disabled:opacity-60">
        {sending ? "Sending" : "Send request"}
      </button>
    </form>
  );
}
