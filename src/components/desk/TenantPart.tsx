"use client";

import type { FlatFile, Tenancy } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { CONDITIONS } from "@/components/desk/InspectionsPart";
import { Act, Facts, Field, Fold, Pick, RunForm, Tag, Words } from "@/components/kit/ui";
import { files, optional, paise, saveFiles, text } from "@/components/kit/api";
import { day, month, rupees, say, thisMonth, today } from "@/components/kit/words";

function MoveIn({ flat }: { flat: FlatFile }) {
  const { act } = useDesk();
  const accepted = flat.applicants.find((a) => a.status === "accepted");
  const rent = Number(accepted?.proposed_rent_paise ?? flat.listing?.monthly_rent_paise ?? 0) / 100;
  async function save(d: FormData) {
    const [agreementDocumentId] = await saveFiles("agreement", flat.id, files(d, "agreement"));
    const photoIds = await saveFiles("inspection_photo", flat.id, files(d, "photos"));
    await act("move_tenant_in", {
      propertyId: flat.id, applicationId: accepted?.id, agreementDocumentId, photoIds, notes: text(d, "notes"),
      tenant: accepted ? undefined : { fullName: text(d, "fullName"), email: text(d, "email"), phone: optional(d, "phone") },
      startDate: text(d, "start"), endDate: text(d, "end"), monthlyRentPaise: paise(d, "rent"), securityDepositPaise: paise(d, "deposit"),
    }, "The tenant has moved in. Record the deposit once the owner has it.");
  }
  return (
    <RunForm button="Move the tenant in" look="brass" run={save}>
      {accepted ? <p>For <span className="font-semibold">{accepted.applicant_name}</span>, the accepted applicant.</p> : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Tenant's name" name="fullName" required minLength={2} /><Field label="Email" name="email" type="email" required /><Field label="Phone" name="phone" type="tel" />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="First day" name="start" type="date" required defaultValue={accepted?.proposed_move_in ?? today()} />
        <Field label="Last day" name="end" type="date" required />
        <Field label="Rent a month, ₹" name="rent" type="number" min={1} step="any" required defaultValue={rent || undefined} />
        <Field label="Deposit, ₹" name="deposit" type="number" min={0} step="any" required defaultValue={flat.listing ? Number(flat.listing.security_deposit_paise) / 100 : undefined} />
      </div>
      <Field label="Signed rent agreement, PDF or photo" name="agreement" type="file" accept="application/pdf,image/*" required />
      <Words label="Move-in record" name="notes" required minLength={3} maxLength={1000} placeholder="Meter 4312. Two fans, one geyser. Main door keys, 2." />
      <Field label="Photos of each room" name="photos" type="file" accept="image/*" multiple />
    </RunForm>
  );
}

function RentRows({ flat }: { flat: FlatFile }) {
  if (flat.rent.length === 0) return <p className="text-muted">No rent is due yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {flat.rent.slice(0, 12).map((r) => {
        const left = Number(r.amount_paise) - Number(r.paid_paise);
        return (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span><span className="font-semibold">{month(r.period_key)}</span>: {rupees(r.paid_paise)} of {rupees(r.amount_paise)}, due {day(r.due_date)}</span>
            <Tag strong={left > 0 && r.due_date < today()}>{left <= 0 ? "Paid" : r.due_date < today() ? `Late, ${rupees(left)} left` : say(r.status)}</Tag>
          </li>
        );
      })}
    </ul>
  );
}

function Leaving({ t }: { t: Tenancy }) {
  const { act } = useDesk();
  async function moveOut(d: FormData, propertyId: string) {
    const photoIds = await saveFiles("inspection_photo", propertyId, files(d, "photos"));
    await act<{ refundBalancePaise: number }>("move_tenant_out", {
      tenancyId: t.id, condition: text(d, "condition"), notes: text(d, "notes"), photoIds, keysReturned: d.get("keys") === "on", approvedDeductionsPaise: paise(d, "deductions"),
    }, (r) => `The tenancy is closed. The owner returns ${rupees(r.refundBalancePaise)} of the deposit to the tenant.`);
  }
  return (
    <>
      {t.status === "active" ? <Fold title="The tenant or owner gave notice"><RunForm button="Record the notice" look="plain" run={(d) => act("tenant_notice", { tenancyId: t.id, reason: text(d, "reason") }, "Notice recorded.")}><Words label="Who gave notice, and the last day" name="reason" required minLength={3} /></RunForm></Fold> : null}
      <Fold title="The tenant is moving out">
        <RunForm button="Close the tenancy" run={(d) => moveOut(d, t.property_id)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Pick label="Condition" name="condition" options={CONDITIONS} />
            <Field label="Taken off the deposit, ₹" name="deductions" type="number" min={0} step="any" defaultValue={0} hint="Agree this with the owner and tenant first" />
          </div>
          <Words label="Move-out record" name="notes" required minLength={3} maxLength={1000} />
          <Field label="Photos" name="photos" type="file" accept="image/*" multiple />
          <label className="flex min-h-[44px] items-center gap-3 font-semibold"><input type="checkbox" name="keys" required className="h-5 w-5 accent-roof" />All keys are back</label>
        </RunForm>
      </Fold>
    </>
  );
}

function Running({ flat, t }: { flat: FlatFile; t: Tenancy }) {
  const { act, giveLink } = useDesk();
  const depositLeft = Number(t.security_deposit_paise) - Number(t.deposit_received_paise);
  async function link() {
    const { inviteToken } = await act<{ inviteToken: string }>("tenant_link", { tenancyId: t.id }, "New link made. It is at the top of this page.");
    giveLink({ token: inviteToken, phone: flat.applicants.find((a) => a.status === "accepted")?.phone, say: "Open this link to set your password. You can see your rent and report repairs there:" });
  }
  return (
    <>
      <Facts rows={[["Tenant", t.tenant_name ?? "Not named"], ["Agreement", `${day(t.start_date)} to ${day(t.end_date)}${t.status === "notice" ? ", notice given" : ""}`], ["Rent", `${rupees(t.monthly_rent_paise)} a month`], ["Deposit with the owner", `${rupees(t.deposit_received_paise)} of ${rupees(t.security_deposit_paise)}`]]} />
      <div className="mt-5"><Act label={t.tenant_has_login ? "Password reset link" : "Give the tenant a login"} run={link} /></div>
      <h3 className="mb-1 mt-8 text-lg font-bold">Rent</h3>
      <RentRows flat={flat} />
      <div className="mt-4">
        <Fold title="Rent reached the owner" open>
          <RunForm button="Record the rent" run={(d) => act("record_rent", { tenancyId: t.id, periodKey: text(d, "month"), amountPaise: paise(d, "amount"), reference: text(d, "reference"), receivedOn: optional(d, "on") }, "Rent recorded.")}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="For which month" name="month" type="month" required defaultValue={thisMonth()} />
              <Field label="Amount, ₹" name="amount" type="number" min={1} step="any" required defaultValue={Number(t.monthly_rent_paise) / 100} />
              <Field label="Bank reference" name="reference" required minLength={3} maxLength={80} />
              <Field label="Date it arrived" name="on" type="date" max={today()} defaultValue={today()} />
            </div>
          </RunForm>
        </Fold>
        {depositLeft > 0 ? (
          <Fold title="The deposit reached the owner" open>
            <RunForm button="Record the deposit" run={(d) => act("record_deposit", { tenancyId: t.id, amountPaise: paise(d, "amount"), reference: text(d, "reference") }, "Deposit recorded.")}>
              <div className="grid max-w-xl gap-4 sm:grid-cols-2"><Field label="Amount, ₹" name="amount" type="number" min={1} step="any" required defaultValue={depositLeft / 100} /><Field label="Bank reference" name="reference" required minLength={3} maxLength={80} /></div>
            </RunForm>
          </Fold>
        ) : null}
        <Fold title="Renew the agreement">
          <RunForm button="Renew" run={(d) => act("renew_tenancy", { tenancyId: t.id, newEndDate: text(d, "end"), newMonthlyRentPaise: paise(d, "rent") }, "Agreement renewed.")}>
            <div className="grid max-w-xl gap-4 sm:grid-cols-2"><Field label="New last day" name="end" type="date" required min={t.end_date} /><Field label="New rent a month, ₹" name="rent" type="number" min={1} step="any" required defaultValue={Number(t.monthly_rent_paise) / 100} /></div>
          </RunForm>
        </Fold>
        <Leaving t={t} />
      </div>
    </>
  );
}

export function TenantPart({ flat }: { flat: FlatFile }) {
  if (flat.tenancy) return <Running flat={flat} t={flat.tenancy} />;
  const accepted = flat.applicants.some((a) => a.status === "accepted");
  return (
    <>
      {accepted ? null : <p className="mb-4 text-muted">Nobody lives here.</p>}
      <Fold title="Move a tenant in" open={accepted}><MoveIn flat={flat} /></Fold>
    </>
  );
}
