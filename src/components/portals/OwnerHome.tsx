"use client";

import type { FlatFile, RentMonth, Report } from "@/lib/flats";
import { Camera, FileText, Home, IndianRupee, Wrench, ClipboardCheck, BellRing, ListChecks } from "lucide-react";
import { DashShell, Feed, Profile, Summary, type Event, type MenuGroup } from "@/components/kit/dash";
import { OwnerDecisions, waitingFor } from "@/components/portals/OwnerDecisions";
import { DepositFacts } from "@/components/portals/DepositFacts";
import { ReportProblem } from "@/components/portals/ReportProblem";
import { files, saveFiles, useLoad } from "@/components/kit/api";
import { Files } from "@/components/kit/files";
import { LINK } from "@/components/kit/look";
import { Facts, Field, Fold, PageState, Part, PhotoRow, RunForm, Tag } from "@/components/kit/ui";
import { day, fee, moment, month, rupees, say, today, visits } from "@/components/kit/words";
import { SITE } from "@/config/site";

function status(f: FlatFile): string {
  if (f.agreement?.status !== "active") return "Starting with Ibhan";
  if (f.tenancy?.status === "move_in_pending") return "Waiting for you to confirm the tenant";
  if (f.tenancy) return `Rented to ${f.tenancy.tenant_name ?? "a tenant"} until ${day(f.tenancy.end_date)}`;
  if (f.listing?.publication_state === "published") return `Listed at ${rupees(f.listing.monthly_rent_paise)} a month. ${visits(f.listing.visits_booked, f.listing.visits_done)}`;
  if (f.listing?.publication_state === "reserved") return "Held for the tenant you approved";
  return f.agreement.service_scope === "maintenance_only" ? "Being looked after" : "Getting ready to list";
}

/** Shown until management starts, so the owner always knows whose turn it is. */
function Starting({ f, reload }: { f: FlatFile; reload: () => Promise<void> }) {
  const a = f.agreement;
  if (!a || a.status === "active") return null;
  const proved = f.owner?.verification_status === "verified";
  const sent = f.papers.some((p) => p.classification === "verification_evidence");
  const steps: [string, boolean, string][] = [
    ["You accept the offer", Boolean(a.accepted_at), "Read it above, then type your name."],
    ["You send proof that the flat is yours", proved || sent, "A sale deed, tax bill or society letter."],
    ["Ibhan checks the paper", proved, "We call you if anything is unclear."],
    ["You sign the agreement", Boolean(a.signed_document_id), "We bring it, or email it if you are away."],
    ["We take the keys and start", false, "Photos and a note follow the first visit."],
  ];
  const add = async (data: FormData) => { await saveFiles("verification_evidence", f.id, files(data, "file")); await reload(); };
  return (
    <Part id={`${f.id}-start`} title="Getting started">
      <ol className="space-y-3">
        {steps.map(([name, done, hint], i) => (
          <li key={name} className="grid grid-cols-[36px_1fr] gap-3">
            <span aria-hidden="true" className={`flex h-9 w-9 items-center justify-center rounded-md font-bold ${done ? "bg-pine text-white" : "bg-leaf text-pine"}`}>{done ? "✓" : i + 1}</span>
            <span><span className="font-semibold">{name}</span>{done ? <span className="text-muted"> (done)</span> : <span className="block text-muted">{hint}</span>}</span>
          </li>
        ))}
      </ol>
      {proved ? null : (
        <div className="mt-6 max-w-xl"><RunForm button={sent ? "Send another paper" : "Send proof of ownership"} done="We have your paper." run={add}><Field label="Paper, PDF or photo" name="file" type="file" accept="application/pdf,image/*" required hint="Only you and Ibhan can open it" /></RunForm></div>
      )}
    </Part>
  );
}

function Rent({ rent }: { rent: RentMonth[] }) {
  if (rent.length === 0) return <p className="text-muted">No rent is due yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm sm:text-base [&_td]:pr-2 [&_th]:pr-2 [&_td]:[overflow-wrap:normal]">
        <thead><tr className="border-b border-line text-muted"><th className="py-2 font-medium">Month</th><th className="font-medium">Rent</th><th className="font-medium">Paid to you</th><th className="font-medium">Status</th></tr></thead>
        <tbody>
          {rent.slice(0, 12).map((r) => {
            const left = Number(r.amount_paise) - Number(r.paid_paise);
            const late = left > 0 && r.due_date < today();
            return (
              <tr key={r.id} className="border-b border-line">
                <td className="py-3 font-semibold">{month(r.period_key)}</td><td>{rupees(r.amount_paise)}</td>
                <td>{rupees(r.paid_paise)}{r.paid_at ? <span className="block text-muted">{day(r.paid_at)}</span> : null}</td>
                <td><Tag strong={late}>{left <= 0 ? "Paid" : late ? `${rupees(left)} late` : `Due ${day(r.due_date)}`}</Tag></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const paid = (r: Report) => r.status === "settled";
function Reports({ reports }: { reports: Report[] }) {
  if (reports.length === 0) return <p className="text-muted">Your first report comes after the first full month.</p>;
  return (
    <ul className="divide-y divide-line">
      {reports.map((r) => (
        <li key={r.id} className="py-4">
          <p className="mb-2 text-lg font-semibold">{month(r.period_key)}</p>
          <Facts rows={[["Rent paid to you", rupees(r.gross_rent_collected_paise)], ["Repairs you approved", rupees(r.approved_expenses_paise)], ["Ibhan's fee", `${rupees(r.management_fee_paise)}${Number(r.management_fee_paise) ? (paid(r) ? ", paid" : ", to pay") : ""}`], ...(Number(r.placement_fee_paise) ? [["Fee for finding your tenant", `${rupees(r.placement_fee_paise)}${paid(r) ? ", paid" : ", to pay"}`] as const] : []), ["Left after repairs and fee", rupees(r.net_payable_paise)]]} />{Number(r.gross_rent_collected_paise) < 0 ? <p className="mt-2 text-muted">Rent shows below zero because money went back to a tenant after an earlier report.</p> : null}
          <Files of="statement" id={r.id} title="Bills and receipts" />
        </li>
      ))}
    </ul>
  );
}

function RepairNote({ r }: { r: FlatFile["repairs"][number] }) {
  const over = ["closed", "resolved", "cancelled"].includes(r.status);
  const stage = over ? "Done" : r.quote_status === "approved" ? (r.work_start ? `Coming ${moment(r.work_start)}` : "You approved the price") : r.quote_status === "submitted" ? "Waiting for your answer" : "Getting a price";
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-4">
      <div><p><span className="font-semibold">{say(r.category)}:</span> {r.description}</p><p className="text-muted">Reported {day(r.created_at)}{r.vendor_name ? `. ${r.vendor_name}` : ""}{r.quote_paise ? `, ${rupees(r.quote_paise)}` : ""}</p>{r.liability === "tenant" ? <p className="text-muted">Your tenant pays: {r.liability_reason}</p> : null}{over && r.resolution_notes ? <p>{r.resolution_notes}</p> : null}<Files of="request" id={r.request_id} /></div>
      <Tag>{stage}</Tag>
    </li>
  );
}

function Flat({ f, reload }: { f: FlatFile; reload: () => Promise<void> }) {
  const running = f.agreement?.status === "active";
  const rentPapers = new Set([f.tenancy, ...f.past].map((t) => t?.agreement_document_id));
  return (
    <article className="space-y-4">
      <header className="flex flex-wrap items-center gap-4 rounded-2xl bg-white p-5 shadow-card">
        {f.listing?.photo_ids[0] ? (
          // eslint-disable-next-line @next/next/no-img-element -- private file from our own store
          <img src={`/api/v1/documents/${f.listing.photo_ids[0]}`} alt="Your flat" width={160} height={112} className="h-28 w-40 rounded-xl object-cover" />
        ) : <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-xl bg-leaf text-pine"><Home className="h-7 w-7" /></span>}
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold">{name(f)}</h2>
          <p className="mt-1 text-muted">{status(f)}</p>
        </div>
      </header>
      <OwnerDecisions f={f} reload={reload} />
      <Starting f={f} reload={reload} />
      {running ? (
        <>
          <Part id={`${f.id}-rent`} title="Rent">
            <Rent rent={f.rent} />
            {f.renewal?.status === "approved" ? <p className="mt-4">You agreed to renew until {day(f.renewal.new_end_date)}, at {rupees(f.renewal.new_rent_paise)} a month from {day(f.renewal.starts_on)}.</p> : null}
            {f.tenancy && f.tenancy.status !== "move_in_pending" ? <p className="mt-4 text-muted">Deposit with you: {rupees(f.tenancy.deposit_received_paise)} of {rupees(f.tenancy.security_deposit_paise)}.</p> : null}
            {f.past[0] && Number(f.past[0].deposit_received_paise) ? <div className="mt-6"><h3 className="mb-3 text-lg font-bold">Deposit of {f.past[0].tenant_name ?? "your last tenant"}, who has left</h3><DepositFacts t={f.past[0]} back="For you to return" /></div> : null}
            {f.past[0] ? <Files of="tenancy" id={f.past[0].id} title={`Receipts for ${f.past[0].tenant_name ?? "your last tenant"}`} /> : null}
            {f.tenancy && f.tenancy.status !== "move_in_pending" ? <Files of="tenancy" id={f.tenancy.id} title="Rent and deposit receipts" /> : null}
          </Part>
          <Part id={`${f.id}-visits`} title="Visits to your flat">
            {f.visits.length === 0 ? <p className="text-muted">Photos and a note appear here after each visit.</p> : (
              <ul className="space-y-6">{f.visits.slice(0, 6).map((v) => <li key={v.id}><p className="font-semibold">{say(v.inspection_type)}, {day(v.completed_at)}{v.inspector ? `, by ${v.inspector}` : ""}</p>{v.summary_notes ? <p className="mt-1 max-w-[70ch]">{v.summary_notes}</p> : null}<PhotoRow ids={v.photo_ids} of={say(v.inspection_type)} /></li>)}</ul>
            )}
          </Part>
          <Part id={`${f.id}-repairs`} title="Repairs">
            {f.repairs.length === 0 ? <p className="mb-4 text-muted">Nothing has been reported.</p> : <ul className="mb-4 divide-y divide-line">{f.repairs.map((r) => <RepairNote key={r.request_id} r={r} />)}</ul>}
            <Fold title="Report a problem"><ReportProblem propertyId={f.id} done={reload} /></Fold>
          </Part>
          <Part id={`${f.id}-reports`} title="Monthly reports"><Reports reports={f.reports} /></Part>
        </>
      ) : null}
      <Part id={`${f.id}-papers`} title="Agreement, keys and papers">
        {f.agreement ? <Facts rows={[["Service", say(f.agreement.service_scope)], ["Fee", fee(f.agreement)], ["Fee for finding a tenant", rupees(f.agreement.placement_fee_paise)], ["Regular visits", say(f.agreement.visit_frequency)]]} /> : null}
        {f.keys.length ? <ul className="mt-5 space-y-1">{f.keys.map((k) => <li key={k.id}><span className="font-semibold">{k.label}</span> with {k.custody_holder ?? "nobody named"} since {day(k.updated_at)}</li>)}</ul> : null}
        {f.papers.length ? <ul className="mt-5 space-y-1">{f.papers.map((p) => <li key={p.id}><a href={`/api/v1/documents/${p.id}`} target="_blank" rel="noopener noreferrer" className={LINK}>{rentPapers.has(p.id) ? "Rent agreement" : say(p.classification)}: {p.original_filename}</a>, {day(p.created_at)}</li>)}</ul> : null}
      </Part>
    </article>
  );
}

const name = (f: FlatFile) => [f.unit, f.complex_name].filter(Boolean).join(", ");
const unpaid = (f: FlatFile) => f.rent.reduce((sum, r) => sum + Math.max(0, Number(r.amount_paise) - Number(r.paid_paise)), 0);
const openRepairs = (f: FlatFile) => f.repairs.filter((r) => !["closed", "resolved", "cancelled"].includes(r.status)).length;

function menuFor(f: FlatFile): MenuGroup {
  const running = f.agreement?.status === "active";
  const to = (part: string) => `#${f.id}-${part}`;
  const answers = waitingFor(f);
  return {
    title: name(f),
    items: [
      ...(answers ? [{ label: "Your answers", icon: BellRing, count: answers, href: to("answers") }] : []),
      ...(f.agreement && !running ? [{ label: "Getting started", icon: ListChecks, href: to("start") }] : []),
      ...(running ? [
        { label: "Rent", icon: IndianRupee, href: to("rent") }, { label: "Visits", icon: Camera, href: to("visits") },
        { label: "Repairs", icon: Wrench, count: openRepairs(f), href: to("repairs") }, { label: "Monthly reports", icon: ClipboardCheck, href: to("reports") },
      ] : []),
      { label: "Papers and keys", icon: FileText, href: to("papers") },
    ],
  };
}

/** What has happened lately, newest first. */
function events(flats: FlatFile[]): Event[] {
  const list = flats.flatMap((f) => [
    ...f.visits.map((v) => ({ key: v.id, on: v.completed_at, icon: Camera, title: say(v.inspection_type), detail: v.summary_notes ?? name(f) })),
    ...f.repairs.map((r) => ({ key: r.request_id, on: r.created_at, icon: Wrench, title: "Repair reported", detail: r.description })),
    ...f.rent.filter((r) => r.paid_at).map((r) => ({ key: r.id, on: r.paid_at!, icon: IndianRupee, title: "Rent paid to you", detail: `${rupees(r.paid_paise)} for ${month(r.period_key)}` })),
    ...f.reports.map((r) => ({ key: r.id, on: r.created_at, icon: ClipboardCheck, title: "Monthly report", detail: month(r.period_key) })),
  ]);
  return list.sort((a, b) => +new Date(b.on) - +new Date(a.on)).slice(0, 8).map(({ on, ...e }) => ({ ...e, at: day(on) }));
}

export function OwnerHome() {
  const { data, error, reload } = useLoad<{ flats: FlatFile[] }>("/api/v1/owner");
  if (!data) return <PageState error={error} retry={() => void reload()} />;
  const { flats } = data;
  const sum = (of: (f: FlatFile) => number) => flats.reduce((total, f) => total + of(f), 0);
  const first = (test: (f: FlatFile) => unknown, part: string) => `#${(flats.find(test) ?? flats[0])?.id}-${part}`;
  return (
    <DashShell title={`Your ${flats.length === 1 ? "flat" : "flats"}`} label="Your flats" menu={flats.map(menuFor)}
      aside={<Feed title="Latest" events={events(flats)} empty="Visits, repairs and rent appear here." />}>
      <Profile role="House owner" figures={[["Flats", flats.length], ["Rented", flats.filter((f) => f.tenancy).length], ["Rent a month", rupees(sum((f) => Number(f.tenancy?.monthly_rent_paise ?? 0)))]]} />
      {flats.length ? <Summary tiles={[
        { label: "Needs your answer", value: sum(waitingFor), note: "Tenants, prices, listings", href: first(waitingFor, "answers") },
        { label: "Open repairs", value: sum(openRepairs), note: "Being worked on", href: first(openRepairs, "repairs") },
        { label: "Rent still to come", value: rupees(sum(unpaid)), note: "Not yet paid", href: first(unpaid, "rent") },
      ]} /> : null}
      <p className="text-muted">Something wrong or urgent? Call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.</p>
      {flats.length === 0 ? <p className="rounded-2xl bg-white p-5 text-lg shadow-card">No flat is linked to your login yet. Call us and we will add it.</p> : flats.map((f) => <Flat key={f.id} f={f} reload={reload} />)}
    </DashShell>
  );
}
