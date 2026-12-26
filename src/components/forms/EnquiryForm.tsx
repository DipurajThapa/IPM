"use client";

import { useRef, useState } from "react";
import { CallTime, Choose, FURNISHED, SIZE_CHOICES } from "@/components/forms/Choices";
import { answersOf, renterQuestions, type Answers } from "@/components/forms/rules";
import { OwnerCta } from "@/components/forms/OwnerCta";
import { OffersTick } from "@/components/forms/OffersTick";
import { submitLead } from "@/components/forms/lead";
import { optional, text } from "@/components/kit/api";
import { Field, Words } from "@/components/kit/ui";
import { TRADES } from "@/components/kit/words";
import { LINK } from "@/components/kit/look";
import { AMENITIES, AMENITY_KEYS, type Amenity } from "@/config/amenities";
import { COMPLEXES, SITE } from "@/config/site";

interface EnquiryFormProps {
  source: "website_owner" | "website_tenant" | "website_vendor" | "website_contact";
  intent: "tenant_enquiry" | "vendor_empanelment" | "general";
  title: string;
  subtitle: string;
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
const NeedFields = ({ chosen, answers }: { chosen: Chosen; answers: Answers }) => (
  <>
    <Choose label="Size" name="bhk" options={SIZE_CHOICES} value={chosen.bhk} blank="Any size" className="col-span-1" />
    <Choose label="Rent up to" name="budget" options={BUDGETS} value={chosen.maxRentInr} blank="Any rent" className="col-span-1" />
    <Choose label="Community" name="locality" options={COMPLEXES} value={chosen.complex} blank="Any community" />
    <Choose label="Furnishing" name="furnishing" options={FURNISHED} value={chosen.furnishing} blank="Any furnishing" />
    <Choose label="Moving in" name="moveIn" options={["Right away", "Within a month", "In 2 to 3 months", "Later"]} />
    <CallTime />
    {renterQuestions(answers).month ? <Field label="Which month?" name="month" type="month" className="col-span-2" /> : null}
    <details open={Boolean(chosen.has)} className="col-span-2">
      <summary className="flex min-h-[44px] w-fit cursor-pointer items-center text-[15px] font-semibold underline underline-offset-4">Add things you must have</summary>
      <div className="grid grid-cols-2 gap-x-4">
        {Object.entries(AMENITIES).map(([key, name]) => (
          <label key={key} className="flex min-h-[44px] items-center gap-2.5 text-sm"><input type="checkbox" name="has" value={key} defaultChecked={[chosen.has ?? []].flat().includes(key)} className="h-5 w-5 shrink-0 accent-roof" />{name}</label>
        ))}
      </div>
    </details>
  </>
);

/** The questions that belong to one kind of visitor. On the contact page, "I am" decides which kind. */
function AboutFields({ intent, chosen, answers }: { intent: EnquiryFormProps["intent"]; chosen: Chosen; answers: Answers }) {
  if (intent === "tenant_enquiry") return <NeedFields chosen={chosen} answers={answers} />;
  if (intent === "vendor_empanelment") return (
    <>
      <Choose label="Your trade" name="trade" options={TRADES.map(([, name]) => name)} />
      <Field label="Area you work in" name="area" id="area" defaultValue="Joka, Kolkata" className="col-span-2 sm:col-span-1" />
    </>
  );
  return (
    <>
      <p className="col-span-2 text-[15px]">Own a flat? <OwnerCta className={LINK} icon={false} /></p>
      <Choose label="I am" name="about" options={[["tenant_enquiry", "Looking for a flat"]]} blank="Asking about something else" className="col-span-2" />
      {answers.about === "tenant_enquiry" ? <NeedFields chosen={chosen} answers={answers} /> : null}
    </>
  );
}

export function EnquiryForm({ source, intent, title, subtitle, notesLabel = "Notes", notesPlaceholder = "When is a good time to call? Anything else we should know?", chosen = {} }: EnquiryFormProps) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [idempotencyKey, setKey] = useState(() => crypto.randomUUID());
  const failed = useRef(false);
  const [answers, setAnswers] = useState<Answers>({});
  const kind = (answers.about || intent) as EnquiryFormProps["intent"];
  const renter = kind === "tenant_enquiry";

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setSending(true);
    setError("");
    const result = await submitLead({
      idempotencyKey, source, intent: kind, fullName: text(d, "fullName"), email: text(d, "email") || null, phone: text(d, "phone") || null,
      locality: text(d, "locality") || text(d, "area") || "Joka, Kolkata", propertySummary: text(d, "trade") ? `Trade: ${text(d, "trade")}` : null,
      notes: [renter && text(d, "callTime") && `Call in the: ${text(d, "callTime")}`, text(d, "month") && `Moving in: ${text(d, "month")}`, text(d, "notes")].filter(Boolean).join("\n") || null,
      needs: renter ? readNeeds(d) : undefined, offers: d.get("offers") === "on", consentGiven: d.get("consent") === "on",
    });
    setSending(false);
    failed.current = !result.ok;
    if (result.ok) setSent(true);
    else setError(result.message);
  }

  if (sent) {
    return (
      <div role="status" className="card self-start p-6 sm:p-9">
        <h2 ref={(el) => el?.focus()} tabIndex={-1} className="text-2xl font-bold">Enquiry Received</h2>
        <p className="mt-2">We will call you during office hours, {SITE.hours}.</p>
      </div>
    );
  }
  return (
    <form onSubmit={send} onChange={(e) => {
      setAnswers(answersOf(e.currentTarget));
      if (failed.current) setKey(crypto.randomUUID());
      failed.current = false;
    }} noValidate className="card self-start p-6 sm:p-9">
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-2 text-muted">{subtitle}</p>
      <div className="mt-6 grid grid-cols-2 items-end gap-4">
        <Field label="Your name" name="fullName" id="fullName" required autoComplete="name" className="col-span-2" />
        <Field label="Phone or WhatsApp" name="phone" id="phone" type="tel" autoComplete="tel" placeholder="+91" className="col-span-2 sm:col-span-1" />
        <Field label="Email" name="email" id="email" type="email" autoComplete="email" placeholder="name@example.com" className="col-span-2 sm:col-span-1" />
        <AboutFields intent={intent} chosen={chosen} answers={answers} />
        <Words label={notesLabel} name="notes" id="notes" maxLength={900} placeholder={notesPlaceholder} className="col-span-2" />
        <label className="flex items-start gap-2.5 text-sm text-muted col-span-2">
          <input id="consent" name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
          Ibhan may store these details and contact me about this enquiry.
        </label>
        {renter ? <OffersTick className="col-span-2" /> : null}
      </div>
      {error ? <div role="alert" className="mt-5 rounded-md bg-[#F8ECEB] px-4 py-3 text-[#92352C]"><p className="font-bold">Submission Failed</p><p>{error}</p></div> : null}
      <button type="submit" disabled={sending} className="mt-6 min-h-[52px] w-full rounded-lg bg-pine px-5 text-base font-semibold text-white hover:bg-ink disabled:opacity-60">
        {sending ? "Sending" : "Send request"}
      </button>
    </form>
  );
}
