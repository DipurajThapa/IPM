"use client";

import React, { useState } from "react";
import { COMPLEXES, OWNER_MESSAGE, SITE, whatsappLink } from "@/config/site";
import { FIELD_CLASS, submitLead } from "@/components/forms/lead";

const NEEDS = ["Rent it out", "Look after it while empty", "Manage it with a tenant in it", "Not sure yet"];

/** The main owner enquiry: four quick answers, then Ibhan calls back. */
export function OwnerRequestForm() {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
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
      propertySummary: `Needs: ${data.get("need")}`,
      consentGiven: true,
    });
    setSending(false);
    if (result.ok) setReference(result.leadId);
    else setError(result.message);
  }

  if (reference) {
    return (
      <div role="status" className="rounded-lg bg-white p-7 text-ink sm:p-9">
        <h3 className="text-2xl font-bold">Ibhan has your request</h3>
        <p className="mt-3 text-muted">
          We will call you during office hours, {SITE.hours}. Your reference is{" "}
          <strong className="text-ink">{reference.slice(0, 8).toUpperCase()}</strong>.
        </p>
        <p className="mt-3 text-muted">Then we see the flat together and send you a written offer. You decide after you read it.</p>
        <a href={whatsappLink(OWNER_MESSAGE)} className="mt-6 inline-flex min-h-[48px] items-center rounded-md bg-pine px-5 font-semibold text-white">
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
        <label className="block text-[15px] font-semibold">
          Where is the flat?
          <select name="complex" className={FIELD_CLASS}>
            {COMPLEXES.map((name) => <option key={name}>{name}</option>)}
            <option>Somewhere else in Joka</option>
          </select>
        </label>
      </div>
      <fieldset className="mt-5">
        <legend className="text-[15px] font-semibold">What should Ibhan do?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {NEEDS.map((need, i) => (
            <label key={need} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-md border border-line px-3.5 text-[15px] has-[:checked]:border-roof has-[:checked]:bg-leaf">
              <input type="radio" name="need" value={need} defaultChecked={i === 0} className="h-4 w-4 accent-roof" />
              {need}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-5 flex items-start gap-3 text-sm text-muted">
        <input name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
        Ibhan may store these details and contact me about this flat.
      </label>
      <button type="submit" disabled={sending} className="mt-6 min-h-[52px] w-full rounded-md bg-brass px-5 text-base font-semibold text-ink hover:bg-brass-dark disabled:opacity-60">
        {sending ? "Sending" : "Ask Ibhan to manage my flat"}
      </button>
    </form>
  );
}
