"use client";

import { useState } from "react";
import type { VisitView } from "@/lib/visits";
import { call, files, optional, paise, readPaper, text } from "@/components/kit/api";
import { OffersTick } from "@/components/forms/OffersTick";
import { Field, RunForm } from "@/components/kit/ui";
import { today } from "@/components/kit/words";
import { BookedVisit } from "@/components/visits/BookedVisit";
import { TimePicker } from "@/components/visits/TimePicker";

interface Props { listingId: string; slug: string; monthlyRentPaise: number }
interface Who { fullName: string; phone: string; email?: string }

const NameAndPhone = ({ who }: { who?: Who }) => (
  <>
    <Field label="Your name" name="fullName" required minLength={2} maxLength={120} autoComplete="name" defaultValue={who?.fullName} />
    <Field label="Phone or WhatsApp" name="phone" type="tel" required minLength={7} maxLength={20} autoComplete="tel" defaultValue={who?.phone} />
  </>
);

const Consent = ({ children }: { children: string }) => (
  <label className="flex items-start gap-3 text-sm text-muted">
    <input name="consent" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0 accent-roof" />
    {children}
  </label>
);

function BookVisit({ listingId, slug, booked: done }: Props & { booked: (who: Who) => void }) {
  const [booked, setBooked] = useState<{ visit: VisitView; manageToken: string } | null>(null);
  const [round, setRound] = useState(0);
  if (booked) return <BookedVisit visit={booked.visit} token={booked.manageToken} />;
  const book = async (d: FormData) => {
    const who = { fullName: text(d, "fullName"), phone: text(d, "phone"), email: optional(d, "email") };
    try {
      setBooked(await call("/api/v1/appointments", { listingId, startAt: text(d, "startAt"), ...who, consentGiven: d.get("consent") === "on", offers: d.get("offers") === "on" }));
    } catch (err) {
      setRound((n) => n + 1); // Fetch the times again, so a taken hour is not left selected.
      throw err;
    }
    done(who);
  };
  return (
    <RunForm button="Book this visit" look="brass" run={book}>
      <TimePicker key={round} slug={slug} />
      <NameAndPhone />
      <Field label="Email, if you like" name="email" type="email" autoComplete="email" />
      <Consent>Visiting is free. Ibhan may store these details and contact me about this visit.</Consent>
      <OffersTick />
    </RunForm>
  );
}

function Apply({ listingId, monthlyRentPaise, who }: Props & { who?: Who }) {
  const send = async (d: FormData) =>
    call("/api/v1/applications", {
      listingId, fullName: text(d, "fullName"), email: text(d, "email"), phone: text(d, "phone"),
      proposedRentPaise: paise(d, "rent"), proposedMoveIn: text(d, "moveIn"), consentGiven: d.get("consent") === "on",
      offers: d.get("offers") === "on", papers: await Promise.all(files(d, "papers").map(readPaper)),
    });
  return (
    <RunForm button="Apply for this flat" run={send} done="We have your application. We check your papers, then ask the owner. We call you with the answer.">
      <NameAndPhone who={who} />
      <Field label="Email" name="email" type="email" required autoComplete="email" defaultValue={who?.email} />
      <Field label="Rent you offer a month, ₹" name="rent" type="number" min={1} step="any" required defaultValue={monthlyRentPaise / 100} />
      <Field label="Move-in date" name="moveIn" type="date" required min={today()} suppressHydrationWarning />
      <Field label="Your ID and pay slip, if you have them" name="papers" type="file" accept="image/jpeg,image/png,application/pdf" multiple hint="Up to three photos or PDFs. Only Ibhan staff can open them." />
      <Consent>Ibhan may check my ID and work papers for this application.</Consent>
      <OffersTick />
    </RunForm>
  );
}

export function ListingForms(props: Props) {
  const [who, setWho] = useState<Who>();
  return (
    <div>
      <section id="book-visit" className="scroll-mt-28 p-6 sm:p-8">
        <h2 className="mb-5 text-xl font-semibold">Book a visit</h2>
        <BookVisit {...props} booked={setWho} />
      </section>
      <details className="border-t border-line">
        <summary className="flex min-h-[60px] cursor-pointer items-center px-6 font-semibold sm:px-8">Already seen it? Apply for this flat</summary>
        <div className="px-6 pb-8 sm:px-8"><Apply key={who?.phone} {...props} who={who} /></div>
      </details>
    </div>
  );
}
