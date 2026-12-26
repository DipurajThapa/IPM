"use client";

import { useState } from "react";
import { useDesk } from "@/components/desk/context";
import { Field, Fold, Pick, RunForm, Words } from "@/components/kit/ui";
import { optional, text } from "@/components/kit/api";
import { say } from "@/components/kit/words";

const INTENTS = ["tenant_enquiry", "owner_management", "rent_out", "vendor_empanelment", "general"];

/** For someone who phoned or walked in. It joins their open enquiry when there is one. */
export function AddEnquiry() {
  const { post } = useDesk();
  const [kind, setKind] = useState(INTENTS[0]);
  const add = async (d: FormData) => {
    const intent = text(d, "intent");
    const needs = { bhk: Number(d.get("bhk")) || undefined, maxRentInr: Number(d.get("maxRent")) || undefined };
    await post("/api/v1/leads", {
      idempotencyKey: crypto.randomUUID(), source: "manual", intent, fullName: text(d, "fullName"),
      phone: optional(d, "phone"), email: optional(d, "email"), notes: optional(d, "notes"),
      needs: intent === "tenant_enquiry" ? needs : undefined,
      consentGiven: d.get("consent") === "on", offers: d.get("offers") === "on",
    }, "Enquiry added.");
    setKind(INTENTS[0]); // The form clears itself, so the questions start again too.
  };
  return (
    <Fold title="Add someone who phoned or walked in">
      <RunForm button="Add the enquiry" run={add}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" name="fullName" required minLength={2} maxLength={120} />
          <Field label="Phone" name="phone" type="tel" maxLength={20} />
          <Field label="Email" name="email" type="email" />
          <Pick label="They want" name="intent" onChange={(e) => setKind(e.target.value)} options={INTENTS.map((i) => [i, say(i)])} />
          {kind === "tenant_enquiry" ? <>
          <Pick label="Size wanted" name="bhk" options={[["", "Not known"] as const, ...[1, 2, 3, 4, 5, 6].map((n) => [n, `${n} BHK`] as const)]} />
          <Field label="Most rent a month, ₹" name="maxRent" type="number" min={1} />
          </> : null}
        </div>
        <Words label="Notes" name="notes" maxLength={1000} />
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="consent" required className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />They agreed that Ibhan may keep these details and contact them.</label>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="offers" className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />They asked to hear about other flats that fit.</label>
      </RunForm>
    </Fold>
  );
}
