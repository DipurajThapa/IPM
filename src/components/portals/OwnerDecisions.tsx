"use client";

import type { FlatFile } from "@/lib/flats";
import { call, messageOf, text } from "@/components/kit/api";
import { BUTTON } from "@/components/kit/look";
import { Facts, Field, Notice, PhotoRow, RunForm, Words } from "@/components/kit/ui";
import { day, fee, rupees, say } from "@/components/kit/words";
import { useState } from "react";
import { Files } from "@/components/kit/files";

interface Ask { files?: string; target: "quote" | "application" | "listing" | "renewal" | "tenant" | "tenant_bill" | "unused_rent"; id: string; version?: number; title: string; body: React.ReactNode; yes: string; no: string }

function asks(f: FlatFile): Ask[] {
  const list: Ask[] = [];
  const l = f.listing;
  if (l?.sent_to_owner_at && !l.owner_decision && l.publication_state === "draft") {
    list.push({ target: "listing", id: l.id, version: l.version, title: "Shall we list your flat like this?", yes: "Yes, list it", no: "No, change it",
      body: <><p className="text-lg font-semibold">{l.headline}</p><p className="mt-1 whitespace-pre-line">{l.description}</p><p className="mt-3">Rent {rupees(l.monthly_rent_paise)} a month, deposit {rupees(l.security_deposit_paise)}, free from {day(l.available_from)}. The listing never shows your name or the unit number.</p>{l.photo_ids.length ? <><p className="mt-4 font-semibold">The photos</p><PhotoRow ids={l.photo_ids} of="Listing" /></> : <p className="mt-3">There are no photos yet. We ask you again when we add them.</p>}</> });
  }
  for (const a of f.applicants.filter((x) => !x.owner_decision && ["submitted", "under_review"].includes(x.status))) {
    list.push({ target: "application", id: a.id, version: a.version, title: `Do you accept ${a.applicant_name} as your tenant?`, yes: "Yes, accept", no: "No",
      body: <><p>{a.owner_summary}</p><p className="mt-3">They offer {rupees(a.proposed_rent_paise)} a month and want to move in on {day(a.proposed_move_in)}. The deposit would be {rupees(a.asked_deposit_paise ?? f.listing?.security_deposit_paise)}.</p></> });
  }
  for (const r of f.repairs.filter((x) => x.quote_status === "submitted")) {
    list.push({ target: "quote", id: r.quote_id!, title: `Repair for ${rupees(r.quote_paise)}. Shall we go ahead?`, files: r.request_id, yes: r.liability === "tenant" || r.liability === "ipm" ? "Yes, go ahead" : `Yes, spend ${rupees(r.quote_paise)}`, no: "No",
      body: <><p><span className="font-semibold">The problem:</span> {r.description}</p><p className="mt-1"><span className="font-semibold">The work:</span> {r.quote_scope?.replace(/[.\s]+$/, "")}{r.vendor_name ? `, by ${r.vendor_name}` : ""}.</p>{r.liability === "tenant" ? <p className="mt-1">Your tenant pays for this one: {r.liability_reason}</p> : r.liability === "ipm" ? <p className="mt-1">Ibhan pays for this one.</p> : null}</> });
  }
  for (const r of f.repairs.filter((x) => x.bill_status === "waiting")) {
    list.push({ target: "tenant_bill", id: r.bill_id!, title: `Your tenant paid ${rupees(r.bill_paise)} for a repair. Take it off their rent?`, yes: "Yes, take it off", no: "No", files: r.request_id,
      body: <><p><span className="font-semibold">The problem:</span> {r.description}</p><p className="mt-1">Bill number {r.bill_number}. If you say yes, it shows as a repair cost on your report.</p></> });
  }
  for (const p of f.past.filter((x) => x.unused_rent_status === "waiting")) {
    list.push({ target: "unused_rent", id: p.id, title: `Give back ${rupees(p.unused_rent_paise)} of rent for days not used?`, yes: "Yes, give it back", no: "No, I keep it",
      body: <p>{p.tenant_name ?? "Your tenant"} left on {day(p.end_date)} and had already paid beyond that day. If you say yes, you pay it back to them.</p> });
  }
  const t = f.tenancy;
  if (t?.status === "move_in_pending") {
    list.push({ target: "tenant", id: t.id, title: `Does ${t.tenant_name ?? "this tenant"} already live in your flat?`, yes: "Yes, they live there", no: "No",
      body: <p>The agreement runs from {day(t.start_date)} to {day(t.end_date)}, at {rupees(t.monthly_rent_paise)} a month with a deposit of {rupees(t.security_deposit_paise)}.</p> });
  }
  const n = f.renewal;
  if (n?.status === "waiting") {
    list.push({ target: "renewal", id: n.id, title: `Shall we renew with ${f.tenancy?.tenant_name ?? "your tenant"}?`, yes: "Yes, renew", no: "No",
      body: <p>The agreement would run until {day(n.new_end_date)}. The rent would be {rupees(n.new_rent_paise)} a month from {day(n.starts_on)}. Until then it stays {rupees(f.tenancy?.monthly_rent_paise)}.</p> });
  }
  return list;
}

function Question({ ask, reload, answered }: { ask: Ask; reload: () => Promise<void>; answered: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function answer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pressed = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
    setBusy(true);
    setError("");
    try {
      await call("/api/v1/owner", { action: "decide", target: ask.target, id: ask.id, version: ask.version, decision: pressed.value, note: text(new FormData(e.currentTarget), "note") || undefined });
      answered();
      await reload();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }
  return (
    <div className="rounded-2xl border-2 border-brass bg-white p-5 sm:p-6">
      <h3 className="text-xl font-bold">{ask.title}</h3>
      <div className="mt-3 max-w-[70ch]">{ask.body}</div>
      {ask.files ? <Files of="request" id={ask.files} title="Photos and receipts" open={ask.target === "tenant_bill"} /> : null}
      <form onSubmit={answer}>
      <div className="mt-4 max-w-xl"><Words label="A note for Ibhan, if you like" name="note" rows={2} maxLength={500} /></div>
      {error ? <div className="mt-4"><Notice kind="err">{error}</Notice></div> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" value="approved" disabled={busy} className={BUTTON.brass}>{ask.yes}</button>
        <button type="submit" value="declined" disabled={busy} className={BUTTON.plain}>{ask.no}</button>
      </div>
      </form>
    </div>
  );
}

function Offer({ f, reload }: { f: FlatFile; reload: () => Promise<void> }) {
  const a = f.agreement!;
  return (
    <div className="rounded-2xl border-2 border-brass bg-white p-5 sm:p-6">
      <h3 className="mb-4 text-xl font-bold">Your offer from Ibhan</h3>
      <Facts rows={[["What we do", say(a.service_scope)], ["Our fee", fee(a)], ["Fee for finding a tenant", rupees(a.placement_fee_paise)], ["Regular visits", say(a.visit_frequency)]]} />
      {a.offer_notes ? <p className="mt-4 max-w-[70ch] whitespace-pre-line">{a.offer_notes}</p> : null}
      <p className="mt-4 max-w-[70ch]">Rent and deposit go straight to your bank account. We ask you before every repair, unless water or power must be shut off in an emergency. You also approve the listing and the tenant.</p>
      <p className="mt-2 max-w-[70ch] text-muted">Saying yes here is not the final agreement. We send that for you to read and sign.</p>
      <div className="mt-5 max-w-md">
        <RunForm button="Accept this offer" look="brass" run={async (d) => { await call("/api/v1/owner", { action: "accept_offer", agreementId: a.id, fullName: text(d, "fullName") }); await reload(); }}>
          <Field label="Type your full name to accept" name="fullName" required minLength={2} maxLength={120} autoComplete="name" />
        </RunForm>
      </div>
    </div>
  );
}

const offered = (f: FlatFile) => f.agreement?.status === "pending_signature" && !f.agreement.accepted_at;
/** How many answers this flat is waiting for. */
export const waitingFor = (f: FlatFile) => asks(f).length + (offered(f) ? 1 : 0);

/** Everything that waits for the owner's yes or no, before anything else on the page. */
export function OwnerDecisions({ f, reload }: { f: FlatFile; reload: () => Promise<void> }) {
  const offer = offered(f);
  const list = asks(f);
  const [done, setDone] = useState(false);
  if (!offer && list.length === 0 && !done) return null;
  return (
    <section id={`${f.id}-answers`} aria-label="Needs your answer" className="scroll-mt-4 space-y-4">
      {offer ? <Offer f={f} reload={reload} /> : null}
      {done ? <Notice kind="ok">Thank you, we have your answer.</Notice> : null}
      {list.map((ask) => <Question key={ask.id} ask={ask} reload={reload} answered={() => setDone(true)} />)}
    </section>
  );
}
