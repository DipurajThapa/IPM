"use client";

import React, { useRef, useState } from "react";
import { OWNER_MESSAGE, SITE, whatsappLink } from "@/config/site";
import { Words } from "@/components/kit/ui";
import { flatFacts, flatPlace, OwnerQuestions } from "@/components/forms/Choices";
import { answersOf, NEEDS, type Answers } from "@/components/forms/rules";
import { FIELD_CLASS, submitLead } from "@/components/forms/lead";

/** The one owner enquiry, in the pop-up and on the page: a name, a way to reach them and consent are enough. */
export function OwnerRequestForm({ onSent }: { onSent?: () => void }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  const [idempotencyKey, setKey] = useState(() => crypto.randomUUID());
  const failed = useRef(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const fullName = String(data.get("fullName") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    if (fullName.length < 2) return setError("Enter your name so we know who to ask for.");
    if (!phone && !email) return setError("Enter a phone number or an email address, so we can reach you.");
    if (phone && phone.replace(/\D/g, "").length < 7) return setError("Enter a phone number we can call, with the country code if you live abroad.");
    if (!data.get("consent")) return setError("Tick the box to let Ibhan contact you about this flat.");

    setError("");
    setSending(true);
    const result = await submitLead({
      idempotencyKey,
      source: "website_owner",
      intent: data.get("need") === NEEDS[0] ? "rent_out" : "owner_management",
      fullName,
      phone: phone || null,
      email: email || null,
      notes: String(data.get("notes") ?? "").trim() || null,
      locality: flatPlace(data) || "Joka, Kolkata",
      propertySummary: [`Needs: ${data.get("need")}`, ...flatFacts(data)].join(". ").slice(0, 500),
      consentGiven: true,
    });
    setSending(false);
    failed.current = !result.ok;
    if (!result.ok) return setError(result.message);
    setSent(true);
    onSent?.();
  }

  if (sent) {
    return (
      <div role="status" className="rounded-lg bg-white p-7 text-ink sm:p-9">
        <h3 ref={(el) => el?.focus()} tabIndex={-1} className="text-2xl font-bold">Thank you. We will be in touch</h3>
        <p className="mt-3 text-muted">
          We will contact you during office hours, {SITE.hours}.
        </p>
        <p className="mt-3 text-muted">Then we see the flat together and send you a written offer. You decide after you read it.</p>
        <a href={whatsappLink(OWNER_MESSAGE)} className="mt-6 inline-flex min-h-[48px] items-center rounded-lg bg-pine px-5 font-semibold text-white">
          Send photos of the flat on WhatsApp
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} onChange={(e) => {
      setAnswers(answersOf(e.currentTarget));
      // A correction after a failed send is a new send, or the first copy would quietly win.
      if (failed.current) setKey(crypto.randomUUID());
      failed.current = false;
    }} noValidate className="rounded-lg bg-white p-6 text-ink sm:p-9">
      <div className="grid grid-cols-2 items-end gap-x-4 gap-y-4">
        <label className="col-span-2 block text-[15px] font-semibold sm:col-span-1">
          Your name
          <input name="fullName" autoComplete="name" maxLength={120} className={FIELD_CLASS} />
        </label>
        <label className="col-span-2 block text-[15px] font-semibold sm:col-span-1">
          Phone or WhatsApp
          <input name="phone" type="tel" autoComplete="tel" placeholder="+91" maxLength={20} className={FIELD_CLASS} />
        </label>
        <label className="col-span-2 block text-[15px] font-semibold">
          Email
          <input name="email" type="email" autoComplete="email" maxLength={120} className={FIELD_CLASS} />
        </label>
        <OwnerQuestions answers={answers} askNeed />
        <Words label="Anything else about the flat" name="notes" rows={2} maxLength={1000} className="col-span-2" />
      </div>
      <label className="mt-5 flex items-start gap-3 text-sm text-muted">
        <input name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
        Ibhan may store these details and contact me about this flat.
      </label>
      {error ? (
        <p role="alert" className="mt-5 rounded-md bg-[#F8ECEB] px-4 py-3 text-[15px] font-medium text-[#92352C]">{error}</p>
      ) : null}
      <button type="submit" disabled={sending} className="mt-6 min-h-[52px] w-full rounded-lg bg-pine px-5 text-base font-semibold text-white hover:bg-ink disabled:opacity-60">
        {sending ? "Sending" : "Send my request"}
      </button>
    </form>
  );
}
