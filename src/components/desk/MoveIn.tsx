"use client";

import type { Applicant, FlatFile } from "@/lib/flats";
import { useRef } from "react";
import { useDesk } from "@/components/desk/context";
import { useKnownPerson } from "@/components/desk/known-person";
import { Facts, Field, RunForm, Words } from "@/components/kit/ui";
import { files, optional, paise, saveFiles, text } from "@/components/kit/api";
import { rupees, today } from "@/components/kit/words";

function Papers() {
  return (
    <>
      <Field label="Signed rent agreement, PDF or photo" name="agreement" type="file" accept="application/pdf,image/*" required hint="The owner and the tenant can open it" />
      <Words label="Move-in record" name="notes" required minLength={3} maxLength={1000} placeholder="Meter 4312. Two fans, one geyser. Main door keys, 2." />
      <Field label="Photos of each room" name="photos" type="file" accept="image/*" multiple />
    </>
  );
}

/** Checks the dates first, so nothing is uploaded for a form that would be refused. */
function useMoveIn(flat: FlatFile, done: string) {
  const { act } = useDesk();
  // A refused attempt keeps what it uploaded, so trying again adds no second copy.
  const saved = useRef(new Map<string, Promise<string[]>>());
  const once = (kind: "agreement" | "inspection_photo", chosen: File[]) => {
    const key = `${kind}:${chosen.map((f) => `${f.name}/${f.size}/${f.lastModified}`).join()}`;
    const known = saved.current.get(key) ?? saveFiles(kind, flat.id, chosen);
    saved.current.set(key, known);
    known.catch(() => saved.current.delete(key));
    return known;
  };
  return async (d: FormData, who: object, money: { monthlyRentPaise: number; securityDepositPaise: number }) => {
    const [startDate, endDate] = [text(d, "start"), text(d, "end")];
    if (endDate <= startDate) throw new Error("The last day must come after the first day.");
    const [agreementDocumentId] = await once("agreement", files(d, "agreement"));
    const photoIds = await once("inspection_photo", files(d, "photos"));
    await act("move_tenant_in", { propertyId: flat.id, ...who, ...money, agreementDocumentId, photoIds, notes: text(d, "notes"), startDate, endDate }, done);
  };
}

/** The applicant the owner said yes to, at the rent and deposit the owner approved. */
export function MoveInApproved({ flat, applicant }: { flat: FlatFile; applicant: Applicant }) {
  const moveIn = useMoveIn(flat, "The tenant is saved. Record the deposit once the owner has it.");
  const money = { monthlyRentPaise: Number(applicant.proposed_rent_paise), securityDepositPaise: Number(applicant.asked_deposit_paise ?? flat.listing?.security_deposit_paise ?? 0) };
  return (
    <RunForm button="Move the tenant in" look="brass" run={(d) => moveIn(d, { applicationId: applicant.id }, money)}>
      <Facts rows={[["Tenant the owner approved", applicant.applicant_name], ["Rent", `${rupees(money.monthlyRentPaise)} a month`], ["Deposit", rupees(money.securityDepositPaise)]]} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First day" name="start" type="date" required defaultValue={applicant.proposed_move_in} hint="The first month is charged by the day from here" />
        <Field label="Last day" name="end" type="date" required />
      </div>
      <Papers />
    </RunForm>
  );
}

/** Someone who lived here before Ibhan took over, once the owner confirms it. A new tenant always goes through the owner. */
export function ExistingTenant({ flat }: { flat: FlatFile }) {
  const moveIn = useMoveIn(flat, "Sent to the owner to confirm. The tenant counts once they say yes.");
  const known = useKnownPerson();
  const save = (d: FormData) => known.guard(() => moveIn(
    d,
    { tenant: { fullName: text(d, "fullName"), email: text(d, "email"), phone: optional(d, "phone"), savedDetails: optional(d, "savedDetails") } },
    { monthlyRentPaise: paise(d, "rent"), securityDepositPaise: paise(d, "deposit") }
  ));
  return (
    <RunForm button="Ask the owner to confirm" run={save}>
      <p className="max-w-[65ch] text-muted">Only for someone who lived here before Ibhan took over. The owner confirms them first. For anyone new, take their application and send it to the owner.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Tenant's name" name="fullName" required minLength={2} /><Field label="Email" name="email" type="email" required /><Field label="Phone" name="phone" type="tel" />
      </div>
      {known.field}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Agreement starts" name="start" type="date" required max={today()} />
        <Field label="Agreement ends" name="end" type="date" required />
        <Field label="Rent a month, ₹" name="rent" type="number" min={1} step="any" required />
        <Field label="Deposit, ₹" name="deposit" type="number" min={0} step="any" required />
      </div>
      <Papers />
    </RunForm>
  );
}
