"use client";

import React, { useState } from "react";
import { COMPLEXES, OWNER_MESSAGE, SITE, whatsappLink } from "@/config/site";
import { Chips, FlatFacts, flatFacts } from "@/components/forms/Chips";
import { FIELD_CLASS, submitLead } from "@/components/forms/lead";

const NEEDS = ["Rent it out", "Look after it while empty", "Manage it with a tenant in it", "Not sure yet"];

/** The main owner enquiry: four quick answers, then Ibhan calls back. */
export function OwnerRequestForm() {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const fullName = String(data.get("fullName") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    if (fullName.length < 2) return setError("Enter your name so we know who to ask for.");
    if (phone.replace(/\D/g, "").length < 7) return setError("Enter a phone number we can call, with the country code if you live abroad.");
    if (!data.get("consent")) return setError("Tick the box to let Ibhan contact you about this flat.");

    setError("");
    setSending(true);
    const result = await submitLead({
      idempotencyKey,
      source: "website_owner",
      intent: "owner_management",
      fullName,
      phone,
      email: String(data.get("email") ?? "").trim() || null,
      locality: String(data.get("complex")),
      propertySummary: [`Needs: ${data.get("need")}`, ...flatFacts(data)].join(". "),
      consentGiven: true,
    });
    setSending(false);
    if (result.ok) setSent(true);
    else setError(result.message);
  }

  if (sent) {
    return (
      <div role="status" className="rounded-lg bg-white p-7 text-ink sm:p-9">
        <h3 className="text-2xl font-bold">Ibhan has your request</h3>
        <p className="mt-3 text-muted">
          We will call you during office hours, {SITE.hours}.
        </p>
        <p className="mt-3 text-muted">Then we see the flat together and send you a written offer. You decide after you read it.</p>
        <a href={whatsappLink(OWNER_MESSAGE)} className="mt-6 inline-flex min-h-[48px] items-center rounded-full bg-pine px-5 font-semibold text-white">
          Send photos of the flat on WhatsApp
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-lg bg-white p-6 text-ink sm:p-9">
      {error ? (
        <p role="alert" className="mb-5 rounded-md bg-[#F8ECEB] px-4 py-3 text-[15px] font-medium text-[#92352C]">{error}</p>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-[15px] font-semibold">
          Your name
          <input name="fullName" autoComplete="name" className={FIELD_CLASS} />
        </label>
        <label className="block text-[15px] font-semibold">
          Phone or WhatsApp
          <input name="phone" type="tel" autoComplete="tel" placeholder="+91" className={FIELD_CLASS} />
        </label>
        <label className="block text-[15px] font-semibold">
          Email, if you like
          <input name="email" type="email" autoComplete="email" className={FIELD_CLASS} />
        </label>
      </div>
      <Chips legend="Where is the flat?" name="complex" options={[...COMPLEXES, "Somewhere else in Joka"]} value={COMPLEXES[0]} className="mt-5" />
      <FlatFacts className="mt-4" />
      <Chips legend="What should Ibhan do?" name="need" options={NEEDS} value={NEEDS[0]} className="mt-4" />
      <label className="mt-5 flex items-start gap-3 text-sm text-muted">
        <input name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
        Ibhan may store these details and contact me about this flat.
      </label>
      <button type="submit" disabled={sending} className="mt-6 min-h-[52px] w-full rounded-full bg-ink px-5 text-base font-semibold text-white hover:bg-black disabled:opacity-60">
        {sending ? "Sending" : "Ask Ibhan to manage my flat"}
      </button>
    </form>
  );
}
