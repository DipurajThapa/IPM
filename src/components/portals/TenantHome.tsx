"use client";

import { AlertCircle, Home as HomeIcon, IndianRupee, ListChecks, Wrench } from "lucide-react";
import { DashShell, Feed, Profile, Summary, type Event } from "@/components/kit/dash";
import { DepositFacts } from "@/components/portals/DepositFacts";
import { ReportProblem } from "@/components/portals/ReportProblem";
import { Files } from "@/components/kit/files";
import { call, useLoad } from "@/components/kit/api";
import { LINK } from "@/components/kit/look";
import { Act, Facts, PageState, Part, Tag } from "@/components/kit/ui";
import { day, moment, month, rupees, say, today } from "@/components/kit/words";
import { SITE } from "@/config/site";

interface Tenancy { id: string; property_id: string; complex_name: string; start_date: string; end_date: string; monthly_rent_paise: number; security_deposit_paise: number; status: string; lives_here: boolean; agreement_document_id: string | null; next_rent_paise: number | null; next_rent_from: string | null;
  deposit_received_paise: number; deposit_deducted_paise: number; deposit_disputed_paise: number; deposit_to_return_paise: number; advance_due_back_paise: number; unused_rent_paise: number; unused_rent_status: string | null }
interface Charge { id: string; tenancy_id: string; category: string; period_key: string; due_date: string; amount_paise: number; paid_paise: number; status: string }
interface Request { id: string; category: string; description: string; status: string; resolution_notes: string | null; created_at: string; coming_at?: string | null; can_reopen?: boolean; bill_status?: string | null; bill_paise?: number | null; liability?: string | null; liability_reason?: string | null }

const DONE = ["closed", "resolved", "cancelled"];

function Charges({ charges }: { charges: Charge[] }) {
  if (charges.length === 0) return <p className="text-muted">No rent is due yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {charges.map((c) => {
        const left = Number(c.amount_paise) - Number(c.paid_paise);
        const late = left > 0 && c.due_date.slice(0, 10) < today();
        return (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span><span className="font-semibold">{month(c.period_key)}</span>, {c.category === "rent" ? "rent" : say(c.category).toLowerCase()} {rupees(c.amount_paise)}</span>
            <Tag strong={late}>{left <= 0 ? "Paid" : late ? `${rupees(left)} late` : `${rupees(left)} due ${day(c.due_date)}`}</Tag>
          </li>
        );
      })}
    </ul>
  );
}

function Home({ t, charges, reload }: { t: Tenancy; charges: Charge[]; reload: () => Promise<void> }) {
  const left = t.status === "ended";
  const later = t.next_rent_paise && t.next_rent_from ? ` ${rupees(t.next_rent_paise)} from ${day(t.next_rent_from)}.` : "";
  return (
    <section id={`${t.id}-home`} className="scroll-mt-4 space-y-4">
      <div className="rounded-2xl bg-white p-5 shadow-card">
      <p className="text-lg text-muted">{t.complex_name}. {left ? "Your tenancy here has ended. " : ""}Questions? Call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.</p>
      <div className="mt-6"><Facts rows={[[left ? "Lived here" : "Agreement", left && t.end_date <= t.start_date ? "You did not move in" : `${day(t.start_date)} to ${day(t.end_date)}`], ["Rent", `${rupees(t.monthly_rent_paise)} a month, to the owner's bank account.${later}`], ["Deposit in the agreement", rupees(t.security_deposit_paise)], ["Deposit the owner has received", rupees(t.deposit_received_paise)]]} /></div>
      {t.agreement_document_id ? <p className="mt-4"><a href={`/api/v1/documents/${t.agreement_document_id}`} target="_blank" rel="noopener noreferrer" className={LINK}>Open your rent agreement</a></p> : null}
      </div>
      {left ? <Part id={`${t.id}-deposit`} title="Your deposit"><DepositFacts t={t} back="For the owner to return to you" /></Part> : null}
      <Part id={`${t.id}-rent`} title="Rent">
        <Charges charges={charges.filter((c) => c.tenancy_id === t.id)} />
        <p className="mt-4 text-muted">A payment shows here once Ibhan has checked it with the owner.</p>
        {!left ? <Files of="tenancy" id={t.id} title="Your payment receipts" /> : null}
      </Part>
      {!left ? <Part id={`${t.id}-report`} title="Report a problem"><ReportProblem propertyId={t.property_id} tenancyId={t.id} done={reload} /></Part> : null}
    </section>
  );
}

export function TenantHome() {
  const home = useLoad<{ tenancies: Tenancy[]; charges: Charge[] }>("/api/v1/tenancies");
  const requests = useLoad<{ requests: Request[] }>("/api/v1/requests");
  if (!home.data || !requests.data) return <PageState error={home.error || requests.error} retry={() => { void home.reload(); void requests.reload(); }} />;
  const mine = home.data.tenancies.filter((t) => t.lives_here && ["active", "notice", "ended"].includes(t.status));
  // Every home being rented now, and any old one still owing a deposit back; otherwise the last one.
  const shown = mine.filter((t) => t.status !== "ended" || Number(t.deposit_to_return_paise) > 0);
  const homes = shown.length ? shown : mine.slice(0, 1);
  const { charges } = home.data;
  const asked = requests.data.requests;
  const current = homes[0];
  const due = charges.filter((c) => homes.some((t) => t.id === c.tenancy_id) && Number(c.amount_paise) > Number(c.paid_paise));
  const owed = due.reduce((sum, c) => sum + Number(c.amount_paise) - Number(c.paid_paise), 0);
  const next = [...due].sort((x, y) => x.due_date.localeCompare(y.due_date))[0];
  const open = asked.filter((r) => !DONE.includes(r.status));
  const living = current && current.status !== "ended";
  const events: Event[] = asked.slice(0, 8).map((r) => ({ key: r.id, at: day(r.created_at), icon: Wrench, title: say(r.category), detail: r.description }));
  const menu = current ? [{ items: [
    { label: "Your home", icon: HomeIcon, href: `#${current.id}-home` },
    { label: "Rent", icon: IndianRupee, href: `#${current.id}-rent` },
    ...(living ? [{ label: "Report a problem", icon: AlertCircle, href: `#${current.id}-report` }] : []),
    { label: "Your reports", icon: ListChecks, count: open.length, href: "#problems" },
  ] }] : [];
  return (
    <DashShell title={homes.length && homes.every((t) => t.status === "ended") ? "Your last home" : "Your home"} label="Your home" menu={menu}
      aside={<Feed title="Latest" events={events} empty="Problems you report appear here." />}>
      {current ? (
        <>
          <Profile role="Tenant" figures={[["Rent a month", rupees(current.monthly_rent_paise)], ["Deposit with owner", rupees(current.deposit_received_paise)], ["Agreement ends", day(current.end_date)]]} />
          <Summary tiles={[
            { label: "Rent to pay", value: rupees(owed), note: next ? `Due ${day(next.due_date)}` : "Nothing due", href: `#${current.id}-rent` },
            { label: "Open problems", value: open.length, note: "With Ibhan", href: "#problems" },
            living
              ? { label: "Something broken?", value: "+", note: "Tell Ibhan", href: `#${current.id}-report` }
              : { label: "Deposit to return", value: rupees(current.deposit_to_return_paise), note: "From the owner", href: `#${current.id}-deposit` },
          ]} />
        </>
      ) : null}
      {homes.length ? homes.map((t) => <Home key={t.id} t={t} charges={charges} reload={requests.reload} />) : <p className="rounded-2xl bg-white p-5 text-lg shadow-card">No home is linked to your login yet. Call us on {SITE.phoneDisplay}.</p>}
      <Part id="problems" title="Problems you reported">
        {asked.length === 0 ? <p className="text-muted">None yet.</p> : (
          <ul className="divide-y divide-line">
            {asked.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-4">
                <div><p><span className="font-semibold">{say(r.category)}:</span> {r.description}</p><p className="text-muted">Sent {day(r.created_at)}</p>{r.liability === "tenant" ? <p>You pay for this one: {r.liability_reason}</p> : null}{r.resolution_notes ? <p>{r.resolution_notes}</p> : null}{r.bill_status ? <p>{rupees(r.bill_paise)} you paid: {{ waiting: "waiting for the owner", approved: "comes off your rent", declined: "the owner said no, call us", paid_back: "goes back with your deposit" }[r.bill_status]}.</p> : null}{r.can_reopen ? <div className="mt-2"><Act label="It is not fixed" run={async () => { await call("/api/v1/requests", { action: "not_fixed", requestId: r.id }); await requests.reload(); }} /></div> : null}{living ? <Files of="request" id={r.id} /> : null}</div>
                <Tag>{DONE.includes(r.status) ? "Done" : r.coming_at ? `Repairer coming ${moment(r.coming_at)}` : "With Ibhan"}</Tag>
              </li>
            ))}
          </ul>
        )}
      </Part>
    </DashShell>
  );
}
