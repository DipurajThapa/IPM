"use client";

import { DepositFacts } from "@/components/portals/DepositFacts";
import { ReportProblem } from "@/components/portals/ReportProblem";
import { useLoad } from "@/components/kit/api";
import { LINK } from "@/components/kit/look";
import { Facts, PageState, Part, Tag } from "@/components/kit/ui";
import { day, month, rupees, say, today } from "@/components/kit/words";
import { SITE } from "@/config/site";

interface Tenancy { id: string; property_id: string; complex_name: string; start_date: string; end_date: string; monthly_rent_paise: number; security_deposit_paise: number; status: string; lives_here: boolean; agreement_document_id: string | null;
  deposit_received_paise: number; deposit_deducted_paise: number; deposit_disputed_paise: number; deposit_to_return_paise: number }
interface Charge { id: string; tenancy_id: string; category: string; period_key: string; due_date: string; amount_paise: number; paid_paise: number; status: string }
interface Request { id: string; category: string; description: string; status: string; resolution_notes: string | null; created_at: string }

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

export function TenantHome() {
  const home = useLoad<{ tenancies: Tenancy[]; charges: Charge[] }>("/api/v1/tenancies");
  const requests = useLoad<{ requests: Request[] }>("/api/v1/requests");
  if (!home.data || !requests.data) return <PageState error={home.error || requests.error} retry={() => { void home.reload(); void requests.reload(); }} />;
  const homes = home.data.tenancies.filter((t) => t.lives_here);
  const current = homes.find((t) => ["active", "notice"].includes(t.status)) ?? homes[0];
  const left = current?.status === "ended";
  return (
    <div className="mx-auto max-w-[1000px] px-4 pb-20 pt-10 sm:px-6">
      <h1 className="text-4xl font-bold">{left ? "Your last home" : "Your home"}</h1>
      {current ? (
        <>
          <p className="mt-2 text-lg text-muted">{current.complex_name}. {left ? "Your tenancy here has ended. " : ""}Questions? Call <a href={SITE.phoneHref} className={LINK}>{SITE.phoneDisplay}</a>.</p>
          <div className="mt-6"><Facts rows={[["Agreement", `${day(current.start_date)} to ${day(current.end_date)}`], ["Rent", `${rupees(current.monthly_rent_paise)} a month, to the owner's bank account`], ["Deposit in the agreement", rupees(current.security_deposit_paise)], ["Deposit the owner has received", rupees(current.deposit_received_paise)]]} /></div>
          {current.agreement_document_id ? <p className="mt-4"><a href={`/api/v1/documents/${current.agreement_document_id}`} target="_blank" rel="noopener noreferrer" className={LINK}>Open your rent agreement</a></p> : null}
          {left ? <Part title="Your deposit"><DepositFacts t={current} back="For the owner to return to you" /></Part> : null}
          <Part title="Rent">
            <Charges charges={home.data.charges.filter((c) => c.tenancy_id === current.id)} />
            <p className="mt-4 text-muted">A payment shows here once Ibhan has checked it with the owner.</p>
          </Part>
          {!left ? <Part title="Report a problem"><ReportProblem propertyId={current.property_id} tenancyId={current.id} done={requests.reload} /></Part> : null}
        </>
      ) : <p className="mt-6 text-lg">No home is linked to your login yet. Call us on {SITE.phoneDisplay}.</p>}
      <Part title="Problems you reported">
        {requests.data.requests.length === 0 ? <p className="text-muted">None yet.</p> : (
          <ul className="divide-y divide-line">
            {requests.data.requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-4">
                <div><p><span className="font-semibold">{say(r.category)}:</span> {r.description}</p><p className="text-muted">Sent {day(r.created_at)}</p>{r.resolution_notes ? <p>{r.resolution_notes}</p> : null}</div>
                <Tag>{DONE.includes(r.status) ? "Done" : "With Ibhan"}</Tag>
              </li>
            ))}
          </ul>
        )}
      </Part>
    </div>
  );
}
