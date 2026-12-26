"use client";

import type { FlatFile, PastTenancy, Tenancy } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { CONDITIONS } from "@/components/desk/InspectionsPart";
import { ExistingTenant, MoveInApproved } from "@/components/desk/MoveIn";
import { Files } from "@/components/kit/files";
import { OwnerSaid } from "@/components/desk/OwnerSaid";
import { leftOf, RecordRent, RentRows } from "@/components/desk/RentRows";
import { Act, Facts, Field, Fold, Pick, RunForm, Words } from "@/components/kit/ui";
import { files, optional, paise, saveFiles, text } from "@/components/kit/api";
import { day, rupees, today } from "@/components/kit/words";

function Leaving({ t }: { t: Tenancy }) {
  const { act } = useDesk();
  async function moveOut(d: FormData, propertyId: string) {
    const photoIds = await saveFiles("inspection_photo", propertyId, files(d, "photos"));
    await act<{ refundBalancePaise: number; unusedRentPaise: number }>("move_tenant_out", {
      tenancyId: t.id, leftOn: optional(d, "leftOn"), condition: text(d, "condition"), notes: text(d, "notes"), photoIds, keysReturned: d.get("keys") === "on", approvedDeductionsPaise: paise(d, "deductions"),
    }, (r) => `The tenancy is closed. ${r.refundBalancePaise ? `The owner returns ${rupees(r.refundBalancePaise)} to the tenant.` : "Nothing goes back to the tenant yet."}${r.unusedRentPaise ? ` The owner is now asked about ${rupees(r.unusedRentPaise)} of unused rent.` : ""}`);
  }
  return (
    <>
      {t.status === "active" ? <Fold title="The tenant or owner gave notice"><RunForm button="Record the notice" look="plain" run={(d) => act("tenant_notice", { tenancyId: t.id, reason: text(d, "reason") }, "Notice recorded.")}><Words label="Who gave notice, and the last day" name="reason" required minLength={3} /></RunForm></Fold> : null}
      <Fold title="The tenant is moving out">
        <RunForm button="Close the tenancy" run={(d) => moveOut(d, t.property_id)}>
          <div className="grid gap-4 sm:grid-cols-3">
            {t.start_date > today() ? <p className="text-muted">Not moved in yet, so closing this charges no rent.</p> : <Field label="Last day they lived here" name="leftOn" type="date" required min={t.start_date} max={today()} defaultValue={today()} hint="The last month is charged by the day up to this date" />}
            <Pick label="Condition" name="condition" options={CONDITIONS} />
            <Field label="Taken off for damage, ₹" name="deductions" type="number" min={0} max={Number(t.deposit_received_paise) / 100} step="any" defaultValue={0} hint="Damage only. Unpaid rent comes off by itself" />
          </div>
          <Words label="Move-out record" name="notes" required minLength={3} maxLength={1000} />
          <Field label="Photos" name="photos" type="file" accept="image/*" multiple />
          <label className="flex min-h-[44px] items-center gap-3 font-semibold"><input type="checkbox" name="keys" required className="h-5 w-5 accent-roof" />All keys are back</label>
        </RunForm>
      </Fold>
    </>
  );
}

/** The owner decides on every renewal. The new rent starts the day after the current agreement ends. */
function RenewalPart({ flat, t }: { flat: FlatFile; t: Tenancy }) {
  const { act } = useDesk();
  const r = flat.renewal;
  const terms = r ? `until ${day(r.new_end_date)} at ${rupees(r.new_rent_paise)} a month from ${day(r.starts_on)}` : "";
  if (t.status === "notice") return <p className="mt-5 border-t border-line py-4 text-muted">Notice has been given, so this agreement is not renewed.</p>;
  if (r?.status === "approved") return <p className="mt-5 border-t border-line py-4">The owner agreed to renew {terms}.</p>;
  return (
    <>
      {r?.status === "waiting" ? <div className="mt-5 border-t border-line pt-4"><p>Waiting for the owner to agree to renew {terms}.</p><OwnerSaid target="renewal" id={r.id} /></div> : null}
      <Fold title={r?.status === "waiting" ? "Change the renewal" : "Renew the agreement"}>
        {r?.status === "declined" ? <p className="mb-4">The owner said no to renewing {terms}.{r.owner_note ? ` They wrote: ${r.owner_note}` : ""}</p> : null}
        <RunForm button="Ask the owner" run={(d) => act("propose_renewal", { tenancyId: t.id, newEndDate: text(d, "end"), newMonthlyRentPaise: paise(d, "rent") }, "Sent to the owner. Nothing changes until they say yes.")}>
          <div className="grid max-w-xl gap-4 sm:grid-cols-2"><Field label="New last day" name="end" type="date" required min={t.end_date} /><Field label="New rent a month, ₹" name="rent" type="number" min={1} step="any" required defaultValue={Number(t.monthly_rent_paise) / 100} hint={`Starts the day after ${day(t.end_date)}`} /></div>
        </RunForm>
      </Fold>
    </>
  );
}

function Running({ flat, t }: { flat: FlatFile; t: Tenancy }) {
  const { act, giveLink } = useDesk();
  const rent = flat.rent.filter((r) => r.tenancy_id === t.id);
  const depositLeft = Number(t.security_deposit_paise) - Number(t.deposit_received_paise);
  async function link() {
    const { inviteToken } = await act<{ inviteToken: string }>("tenant_link", { tenancyId: t.id }, "New link made. It is at the top of this page.");
    giveLink({ token: inviteToken, phone: t.tenant_phone ?? undefined, email: t.tenant_email, say: "Open this link to set your password. You can see your rent and report repairs there:" });
  }
  return (
    <>
      <Facts rows={[["Tenant", t.tenant_name ?? "Not named"], ["Agreement", `${day(t.start_date)} to ${day(t.end_date)}${t.status === "notice" ? ", notice given" : ""}`], ["Rent", `${rupees(t.monthly_rent_paise)} a month`], ["Deposit with the owner", `${rupees(t.deposit_received_paise)} of ${rupees(t.security_deposit_paise)}`]]} />
      <div className="mt-5"><Act label={t.tenant_has_login ? "Password reset link" : "Give the tenant a login"} run={link} /></div>
      <h3 className="mb-1 mt-8 text-lg font-bold">Rent</h3>
      <RentRows rent={rent} />
      <div className="mt-4">
        <Fold title="Rent reached the owner" open>
          <RecordRent tenancyId={t.id} rent={rent} monthly={Number(t.monthly_rent_paise)} starts={t.start_date} />
        </Fold>
        <Deposits t={t} />
        <Files of="tenancy" id={t.id} title="Rent and deposit receipts" />
        {depositLeft > 0 ? (
          <Fold title="The deposit reached the owner" open>
            <RunForm button="Record the deposit" run={(d) => act("record_deposit", { tenancyId: t.id, amountPaise: paise(d, "amount"), reference: text(d, "reference") }, "Deposit recorded.")}>
              <div className="grid max-w-xl gap-4 sm:grid-cols-2"><Field label="Amount, ₹" name="amount" type="number" min={1} step="any" required defaultValue={depositLeft / 100} /><Field label="Bank reference" name="reference" required minLength={3} maxLength={80} /></div>
            </RunForm>
          </Fold>
        ) : null}
        <RenewalPart flat={flat} t={t} />
        <Leaving t={t} />
      </div>
    </>
  );
}

function Deposits({ t }: { t: Tenancy }) {
  const { act } = useDesk();
  if (t.deposit_receipts.length === 0) return null;
  return (
    <ul className="my-4 divide-y divide-line">
      {t.deposit_receipts.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-muted">
          <span>Deposit {rupees(d.amount_paise)}, reference {d.reference}</span>
          <Act label="Undo this deposit" sure="Use this for a deposit typed by mistake." run={() => act("undo_deposit", { receiptId: d.id, reason: "Typed by mistake" }, "Deposit undone.")} />
        </li>
      ))}
    </ul>
  );
}

/** Entered by staff as already living there. Nothing counts until the owner confirms. */
function Unconfirmed({ t }: { t: Tenancy }) {
  return (
    <>
      <Facts rows={[["Tenant", t.tenant_name ?? "Not named"], ["Agreement", `${day(t.start_date)} to ${day(t.end_date)}`], ["Rent", `${rupees(t.monthly_rent_paise)} a month`], ["Deposit", rupees(t.security_deposit_paise)]]} />
      <p className="my-4">Waiting for the owner to confirm that this tenant lives here.</p>
      <OwnerSaid target="tenant" id={t.id} />
    </>
  );
}

/** Rent can still arrive after someone has left, and the deposit has to go back. */
function Past({ flat, t }: { flat: FlatFile; t: PastTenancy }) {
  const { act } = useDesk();
  const owed = flat.rent.filter((r) => r.tenancy_id === t.id && leftOf(r) > 0);
  return (
    <li className="border-t border-line py-5 first:border-t-0 first:pt-0">
      <Facts rows={[["Tenant", t.tenant_name ?? "Not named"], ["Lived here", `${day(t.start_date)} to ${day(t.end_date)}`], ["Deposit the owner had", rupees(t.deposit_received_paise)], ["Taken off", rupees(t.deposit_deducted_paise)], ["Rent paid ahead", rupees(t.advance_due_back_paise)], ...(t.unused_rent_status ? [[{ waiting: "Unused rent, waiting for the owner", approved: "Unused rent, going back", declined: "Unused rent the owner keeps" }[t.unused_rent_status]!, rupees(t.unused_rent_paise)] as const] : []), ["For the owner to return", rupees(t.deposit_to_return_paise)]]} />
      {t.unused_rent_status === "waiting" ? <OwnerSaid target="unused_rent" id={t.id} /> : null}
      <Files of="tenancy" id={t.id} title="Receipts" />
      {t.deposit_returned_on ? <p className="mt-3">Deposit given back on {day(t.deposit_returned_on)}.</p> : Number(t.deposit_to_return_paise) > 0 ? (
        <Fold title="The deposit was given back">
          <div className="max-w-sm"><RunForm button="Record it" run={(d) => act("record_deposit_return", { tenancyId: t.id, reference: text(d, "reference") }, "Deposit marked as given back.")}><Field label="Bank reference" name="reference" required minLength={3} maxLength={80} /></RunForm></div>
        </Fold>
      ) : null}
      {owed.length ? <div className="mt-5"><h4 className="font-bold">Rent still owed</h4><RentRows rent={owed} /><div className="mt-4"><RecordRent tenancyId={t.id} rent={owed} /></div></div> : null}
    </li>
  );
}

export function TenantPart({ flat }: { flat: FlatFile }) {
  const accepted = flat.applicants.find((a) => a.status === "accepted");
  const owing = flat.past.some((t) => t.unused_rent_status === "waiting" || (Number(t.deposit_to_return_paise) > 0 && !t.deposit_returned_on) || flat.rent.some((r) => r.tenancy_id === t.id && leftOf(r) > 0));
  return (
    <>
      {flat.tenancy?.status === "move_in_pending" ? <Unconfirmed t={flat.tenancy} /> : null}
      {flat.tenancy && flat.tenancy.status !== "move_in_pending" ? <Running flat={flat} t={flat.tenancy} /> : null}
      {!flat.tenancy && flat.refused ? <p className="mb-4">The owner did not confirm {flat.refused.tenant_name ?? "the tenant"}.{flat.refused.owner_note ? ` They wrote: ${flat.refused.owner_note}` : ""}</p> : null}
      {!flat.tenancy && accepted ? <MoveInApproved key={accepted.id} flat={flat} applicant={accepted} /> : null}
      {!flat.tenancy && !accepted ? (
        <>
          <p className="mb-4 text-muted">Nobody lives here. A new tenant can move in once the owner has said yes to their application.</p>
          {flat.agreement?.status === "active" && !flat.past.length ? <Fold title="Someone already lived here before Ibhan"><ExistingTenant flat={flat} /></Fold> : null}
        </>
      ) : null}
      {flat.past.length ? <Fold title={`Earlier tenants (${flat.past.length})`} open={owing}><ul>{flat.past.map((t) => <Past key={t.id} flat={flat} t={t} />)}</ul></Fold> : null}
    </>
  );
}
