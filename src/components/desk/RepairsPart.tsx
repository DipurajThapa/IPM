"use client";

import type { FlatFile, Repair } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { OwnerSaid } from "@/components/desk/OwnerSaid";
import { LINK } from "@/components/kit/look";
import { Act, Field, Fold, Pick, RunForm, Tag, Words } from "@/components/kit/ui";
import { files, optional, paise, text } from "@/components/kit/api";
import { FileField, Files, sendFiles } from "@/components/kit/files";
import { day, moment, rupees, say, TRADES } from "@/components/kit/words";

const URGENCY = ["standard", "urgent", "emergency"].map((p) => [p, say(p)] as const);
const OVER = ["closed", "cancelled", "resolved"];

const PAYERS = [["owner", "The owner"], ["tenant", "The tenant"], ["ipm", "Ibhan"]] as const;

function PriceForm({ r }: { r: Repair }) {
  const { desk, act } = useDesk();
  const trade = desk.vendors.filter((v) => v.trades.includes(r.category));
  const run = (d: FormData) => act("price_repair", { requestId: r.request_id, vendorId: optional(d, "vendorId"), newVendor: optional(d, "newVendor"), amountPaise: paise(d, "amount"), scopeText: text(d, "scope"), liability: text(d, "payer"), why: optional(d, "why") }, "Price sent to the owner.");
  return (
    <RunForm button="Send the price to the owner" run={run}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Pick label="Repairer" name="vendorId" options={[...trade.map((v) => [v.id, v.name] as const), ...(desk.manager ? [["", "Someone new"] as const] : [])]} />
        {desk.manager ? <div className="hidden [form:has(select[name=vendorId]_option[value='']:checked)_&]:block"><Field label="Name, if new" name="newVendor" maxLength={120} /></div> : null}
        <Field label="Price, ₹" name="amount" type="number" min={1} step="any" required />
      </div>
      <div className="max-w-xs"><Pick label="Who pays" name="payer" options={r.tenancy_id ? PAYERS : PAYERS.filter(([p]) => p !== "tenant")} defaultValue={r.liability ?? "owner"} /></div>
      <Field label="Why they pay" name="why" maxLength={300} defaultValue={r.liability_reason ?? ""} hint="The agreement clause or what was agreed. Needed when the tenant pays." />
      <Words label="What they will do" name="scope" required minLength={3} maxLength={1000} />
    </RunForm>
  );
}

function RepairItem({ r }: { r: Repair }) {
  const { act, post } = useDesk();
  const over = OVER.includes(r.status);
  const approved = r.quote_status === "approved";
  const paidFold = <Fold title="The tenant already paid for this"><RunForm button="Ask the owner to approve it" look="plain" run={async (d) => { await sendFiles("request", r.request_id, files(d, "files")); await act("tenant_paid", { requestId: r.request_id, amountPaise: paise(d, "amount"), billNumber: text(d, "bill") }, "Sent to the owner. It comes off the rent once they say yes."); }}><div className="grid gap-4 sm:grid-cols-2"><Field label="What the tenant paid, ₹" name="amount" type="number" min={1} step="any" required /><Field label="Bill number" name="bill" required maxLength={60} /></div><FileField label="The receipt, as a photo or PDF" /></RunForm></Fold>;
  return (
    <li className="border-t border-line py-6 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-[60ch]"><span className="font-semibold">{say(r.category)}:</span> {r.description}</p>
        <Tag strong={r.priority === "emergency" && !over}>{r.bill_status === "waiting" ? "Waiting for owner" : over ? "Done" : say(r.priority)}</Tag>
      </div>
      <p className="mt-1 text-muted">Reported {day(r.created_at)}{r.vendor_name ? `. ${r.vendor_name}` : ""}{r.quote_paise ? `, ${rupees(r.quote_paise)}` : ""}{r.quote_status ? `, ${{ submitted: "waiting for the owner", approved: "owner said yes", rejected: "owner said no" }[r.quote_status] ?? r.quote_status}` : ""}{!over && r.work_start ? `. Coming ${moment(r.work_start)}` : ""}</p>
      {r.work_status === "declined" && r.work_note ? <p className="mt-2">The repairer cannot come: {r.work_note}</p> : null}
      {r.work_status === "qa_pending" ? <p className="mt-2">The repairer says the work is finished. Check it, then record the bill.</p> : null}
      {r.owner_note ? <p className="mt-2">Owner&apos;s note: {r.owner_note}</p> : null}
      {r.resolution_notes ? <p className="mt-2">{r.resolution_notes}</p> : null}
      {r.bill_ids.length ? <p className="mt-2 flex flex-wrap gap-4">{r.bill_ids.map((id, i) => <a key={id} href={`/api/v1/documents/${id}`} target="_blank" rel="noopener noreferrer" className={LINK}>Repairer&apos;s bill{r.bill_ids.length > 1 ? ` ${i + 1}` : ""}</a>)}</p> : null}
      {r.liability === "tenant" ? <p className="mt-2">The tenant pays: {r.liability_reason}</p> : null}
      <Files of="request" id={r.request_id} />
      {r.bill_status ? <p className="mt-2">The tenant paid {rupees(r.bill_paise)}, bill {r.bill_number}. {{ waiting: "Waiting for the owner to approve it.", approved: "The owner approved it, so it comes off the rent.", declined: "The owner said no to it.", paid_back: "It goes back to the tenant with the deposit." }[r.bill_status]}</p> : null}
      {r.bill_status === "waiting" ? <OwnerSaid target="tenant_bill" id={r.bill_id!} /> : null}
      {r.bill_status === "declined" && r.status === "cancelled" ? paidFold : null}
      {over ? null : (
        <div className="mt-4">
          {r.quote_status === "submitted" ? <OwnerSaid target="quote" id={r.quote_id!} /> : null}
          <Fold title={r.quote_id ? "Change the repairer or price" : "Get a price"} open={!r.quote_id || r.quote_status === "rejected"}><PriceForm r={r} /></Fold>
          {approved && r.work_order_id && r.work_status !== "completed" ? (
            <Fold title="The work is finished" open>
              <RunForm button="Save the bill and close" run={(d) => act("finish_repair", { workOrderId: r.work_order_id, invoiceNumber: text(d, "bill"), amountPaise: paise(d, "amount"), notes: text(d, "notes") }, "Repair closed. It goes on this month's report.")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Bill number" name="bill" required maxLength={60} />
                  <Field label="Bill amount, ₹" name="amount" type="number" min={1} step="any" required defaultValue={Number(r.quote_paise) / 100} />
                </div>
                <Words label="How you checked it" name="notes" required minLength={3} maxLength={1000} />
              </RunForm>
            </Fold>
          ) : null}
          {r.tenancy_id && (!r.liability || r.liability === "owner") ? paidFold : null}
          {r.work_order_id ? <Fold title="Cancel this repair"><RunForm button="Cancel the repair" look="plain" run={(d) => act("cancel_repair", { requestId: r.request_id, reason: text(d, "reason") }, "Repair cancelled.")}><Words label="Why" name="reason" required minLength={3} maxLength={1000} /></RunForm></Fold> : null}
          {r.work_order_id ? null : <Fold title="It fixed itself, or needs no work"><RunForm button="Close without a repair" look="plain" run={(d) => post("/api/v1/requests", { action: "close", requestId: r.request_id, resolutionNotes: text(d, "notes") }, "Closed.")}><Words label="What happened" name="notes" required minLength={3} /></RunForm></Fold>}
        </div>
      )}
      {r.status === "closed" ? <div className="mt-3"><Act label="Open it again" run={() => post("/api/v1/requests", { action: "reopen", requestId: r.request_id, reason: "The problem came back" }, "Opened again.")} /></div> : null}
    </li>
  );
}

export function RepairsPart({ flat }: { flat: FlatFile }) {
  const { post } = useDesk();
  // Not finished while the owner still has to answer about what the tenant paid.
  const done = (r: Repair) => OVER.includes(r.status) && r.bill_status !== "waiting";
  const now = flat.repairs.filter((r) => !done(r));
  const over = flat.repairs.filter(done);
  return (
    <>
      {now.length ? <ul>{now.map((r) => <RepairItem key={r.request_id} r={r} />)}</ul> : <p className="mb-4 text-muted">No open repairs.</p>}
      <Fold title="Add a repair">
        <RunForm button="Add it" run={(d) => post("/api/v1/requests", { propertyId: flat.id, tenancyId: flat.tenancy?.id, category: text(d, "category"), priority: text(d, "priority"), description: text(d, "description") }, "Repair added.")}>
          <div className="grid gap-4 sm:grid-cols-2"><Pick label="Kind of work" name="category" options={TRADES} /><Pick label="How soon" name="priority" options={URGENCY} /></div>
          <Words label="What is wrong" name="description" required minLength={5} maxLength={1000} />
        </RunForm>
      </Fold>
      {over.length ? <Fold title={`Finished repairs (${over.length})`}><ul>{over.map((r) => <RepairItem key={r.request_id} r={r} />)}</ul></Fold> : null}
    </>
  );
}
