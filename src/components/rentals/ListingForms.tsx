"use client";

import { useState } from "react";
import type { VisitView } from "@/lib/visits";
import { call, optional, paise, text } from "@/components/kit/api";
import { Field, RunForm } from "@/components/kit/ui";
import { today } from "@/components/kit/words";
import { BookedVisit } from "@/components/visits/BookedVisit";
import { TimePicker } from "@/components/visits/TimePicker";

interface Props { listingId: string; slug: string; monthlyRentPaise: number }

const NameAndPhone = () => (
  <>
    <Field label="Your name" name="fullName" required minLength={2} maxLength={120} autoComplete="name" />
    <Field label="Phone or WhatsApp" name="phone" type="tel" required minLength={7} maxLength={20} autoComplete="tel" />
  </>
);

function BookVisit({ listingId, slug }: Props) {
  const [booked, setBooked] = useState<{ visit: VisitView; manageToken: string } | null>(null);
  if (booked) return <BookedVisit visit={booked.visit} token={booked.manageToken} />;
  const book = async (d: FormData) =>
    setBooked(await call("/api/v1/appointments", { listingId, startAt: text(d, "startAt"), fullName: text(d, "fullName"), phone: text(d, "phone"), email: optional(d, "email") }));
  return (
    <RunForm button="Book this visit" look="brass" run={book}>
      <TimePicker slug={slug} />
      <NameAndPhone />
      <Field label="Email, if you like" name="email" type="email" autoComplete="email" />
      <p className="text-sm text-muted">Visiting is free. Ibhan keeps these details to arrange your visit.</p>
    </RunForm>
  );
}

function Apply({ listingId, monthlyRentPaise }: Props) {
  const send = (d: FormData) =>
    call("/api/v1/applications", {
      listingId, fullName: text(d, "fullName"), email: text(d, "email"), phone: text(d, "phone"),
      proposedRentPaise: paise(d, "rent"), proposedMoveIn: text(d, "moveIn"), consentGiven: d.get("consent") === "on",
    });
  return (
    <RunForm button="Apply for this flat" run={send} done="We have your application. We check your papers, then ask the owner. We call you with the answer.">
      <NameAndPhone />
      <Field label="Email" name="email" type="email" required autoComplete="email" />
      <Field label="Rent you offer a month, ₹" name="rent" type="number" min={1} step="any" required defaultValue={monthlyRentPaise / 100} />
      <Field label="Move-in date" name="moveIn" type="date" required min={today()} suppressHydrationWarning />
      <label className="flex items-start gap-3 text-sm text-muted">
        <input name="consent" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
        Ibhan may check my ID and work papers for this application.
      </label>
    </RunForm>
  );
}

export function ListingForms(props: Props) {
  return (
    <div className="rounded-b-lg border border-t-0 border-line">
      <section id="book-visit" className="scroll-mt-28 p-6 sm:p-8">
        <h2 className="mb-4 text-2xl font-bold">Book a visit</h2>
        <BookVisit {...props} />
      </section>
      <details className="border-t border-line">
        <summary className="flex min-h-[60px] cursor-pointer items-center px-6 font-semibold sm:px-8">Already seen it? Apply for this flat</summary>
        <div className="px-6 pb-8 sm:px-8"><Apply {...props} /></div>
      </details>
    </div>
  );
}
