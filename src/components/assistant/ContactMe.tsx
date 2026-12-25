"use client";

import { useState } from "react";
import type { RenterNeeds } from "@/lib/renter-needs";
import { call, optional, text } from "@/components/kit/api";
import { Field, Pick, RunForm } from "@/components/kit/ui";

/** Passes the visitor and their question to a person at Ibhan. */
export function ContactMe({ question, needs, done }: { question: string; needs: RenterNeeds; done: () => void }) {
  const [key] = useState(() => crypto.randomUUID());
  async function send(d: FormData) {
    const intent = text(d, "about");
    await call("/api/v1/leads", {
      idempotencyKey: key, source: "website_assistant", intent, fullName: text(d, "fullName"), phone: text(d, "phone"), email: optional(d, "email"),
      notes: `Asked the assistant: ${question}`.slice(0, 1000), needs: intent === "tenant_enquiry" ? needs : undefined, consentGiven: d.get("consent") === "on",
    });
    done();
  }
  return (
    <div className="rounded-md border border-line bg-white p-4">
      <RunForm button="Ask Ibhan to call me" look="brass" run={send}>
        <Pick label="I am" name="about" options={[["tenant_enquiry", "Looking for a flat"], ["owner_management", "A flat owner"], ["general", "Asking about something else"]]} />
        <Field label="Your name" name="fullName" required minLength={2} maxLength={120} autoComplete="name" />
        <Field label="Phone or WhatsApp" name="phone" type="tel" required minLength={7} maxLength={20} autoComplete="tel" />
        <label className="flex items-start gap-2.5 text-sm text-muted"><input name="consent" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />Ibhan may store these details and this question, and contact me.</label>
      </RunForm>
    </div>
  );
}
