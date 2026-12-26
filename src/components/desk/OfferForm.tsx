"use client";

import { useState } from "react";
import type { DeskLead } from "@/lib/desk";
import type { FlatFile } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { useKnownPerson } from "@/components/desk/known-person";
import { Field, Pick, RunForm, Words } from "@/components/kit/ui";
import { optional, paise, text } from "@/components/kit/api";
import { say } from "@/components/kit/words";

const NEW = "new";
const FURNISHING = (["unfurnished", "semi_furnished", "fully_furnished"] as const).map((k) => [k, say(k)] as const);

/** Where the flat is and what it is. Used for an offer and for a flat added by itself. */
export function FlatFields({ named }: { named?: string | null }) {
  const { desk } = useDesk();
  const wanted = named?.trim().toLowerCase();
  const [complex, setComplex] = useState(() => (wanted && desk.complexes.find((c) => c.name.toLowerCase() === wanted)?.id) || (desk.complexes.length ? "" : NEW));
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Pick label="Complex" name="complexId" required value={complex} onChange={(e) => setComplex(e.target.value)} options={[["", named ? `Choose. The owner wrote ${named}` : "Choose the complex"] as const, ...desk.complexes.map((c) => [c.id, c.name] as const), [NEW, "Another complex"]]} />
      {complex === NEW ? (
        <>
          <Field label="Name of the complex" name="newComplex" required minLength={2} />
          <Field label="Its address" name="address" required minLength={4} />
        </>
      ) : null}
      <Field label="Tower or block" name="tower" maxLength={40} hint="Leave empty only if the complex has one building" />
      <Field label="Unit number" name="unit" required maxLength={40} hint="Never shown to renters" />
      <Pick label="Size" name="bhk" defaultValue="2" options={[1, 2, 3, 4, 5].map((n) => [n, `${n} BHK`])} />
      <Pick label="Furnishing" name="furnishing" options={FURNISHING} />
    </div>
  );
}

export function readFlat(data: FormData) {
  const complexId = text(data, "complexId");
  return {
    complexId: complexId === NEW ? undefined : complexId,
    newComplex: optional(data, "newComplex"),
    newComplexAddress: optional(data, "address"),
    blockTower: optional(data, "tower"),
    unit: text(data, "unit"),
    bhk: Number(data.get("bhk")),
    furnishing: text(data, "furnishing"),
  };
}

export function OfferForm({ lead, flat }: { lead?: DeskLead; flat?: FlatFile }) {
  const { act, giveLink, openFlat } = useDesk();
  const [byPercent, setByPercent] = useState(true);
  const known = useKnownPerson();
  const owner = flat?.owner;

  async function send(data: FormData) {
    const phone = optional(data, "phone");
    const result = await known.guard(() => act<{ propertyId: string; inviteToken: string | null }>("prepare_offer", {
      leadId: lead?.id, propertyId: flat?.id, flat: flat ? undefined : readFlat(data),
      fullName: text(data, "fullName"), email: text(data, "email"), phone, savedDetails: optional(data, "savedDetails"),
      serviceScope: text(data, "serviceScope"), visitFrequency: text(data, "visitFrequency"),
      feeType: byPercent ? "percentage" : "fixed_paise", feeValue: byPercent ? Number(data.get("fee")) : paise(data, "fee"),
      placementFeePaise: paise(data, "placement"), notes: optional(data, "notes"),
    }, "The offer is ready and on the owner's page. Let them know."));
    if (result.inviteToken) giveLink({ token: result.inviteToken, phone, email: text(data, "email"), say: "Your offer from Ibhan is ready. Open this link to read it and set your password:" });
    openFlat(result.propertyId);
  }

  return (
    <RunForm button="Prepare the offer" look="brass" run={send}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Owner's name" name="fullName" required minLength={2} defaultValue={owner?.full_name ?? lead?.full_name} />
        <Field label="Email for their login" name="email" type="email" required defaultValue={owner?.email ?? lead?.email ?? ""} />
        <Field label="Phone or WhatsApp" name="phone" type="tel" defaultValue={owner?.phone ?? lead?.phone ?? ""} />
      </div>
      {known.field}
      {flat ? null : <FlatFields named={lead?.locality} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Pick label="What Ibhan will do" name="serviceScope" options={["full_management", "leasing_only", "maintenance_only"].map((k) => [k, say(k)])} />
        <Pick label="Visits" name="visitFrequency" defaultValue="monthly" options={["fortnightly", "monthly", "none"].map((k) => [k, say(k)])} />
        <Pick label="Fee is" value={byPercent ? "p" : "f"} onChange={(e) => setByPercent(e.target.value === "p")} options={[["p", "A share of the rent"], ["f", "A fixed amount"]]} />
        <Field label={byPercent ? "Fee, % of the rent" : "Fee a month, ₹"} name="fee" type="number" min={0} max={byPercent ? 100 : undefined} step={byPercent ? 0.01 : "any"} required />
        <Field label="Fee for finding a tenant, ₹" name="placement" type="number" min={0} step="any" defaultValue={0} hint="Goes on the first report after a tenant moves in" />
      </div>
      <Words label="Anything else in the offer" name="notes" maxLength={2000} />
    </RunForm>
  );
}
