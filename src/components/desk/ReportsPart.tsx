"use client";

import type { FlatFile, Report } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { Field, Fold, RunForm, Tag } from "@/components/kit/ui";
import { text } from "@/components/kit/api";
import { month, rupees, thisMonth } from "@/components/kit/words";

const owed = (r: Report) => Number(r.management_fee_paise) + Number(r.placement_fee_paise);

export function ReportsPart({ flat }: { flat: FlatFile }) {
  const { act } = useDesk();
  return (
    <>
      {flat.reports.length === 0 ? <p className="mb-4 text-muted">No reports sent.</p> : (
        <ul className="mb-4 divide-y divide-line">
          {flat.reports.map((r) => (
            <li key={r.id} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p><span className="font-semibold">{month(r.period_key)}</span>: rent {rupees(r.gross_rent_collected_paise)}, repairs {rupees(r.approved_expenses_paise)}, our fee {rupees(r.management_fee_paise)}{Number(r.placement_fee_paise) ? `, finding the tenant ${rupees(r.placement_fee_paise)}` : ""}</p>
                <Tag>{owed(r) === 0 ? "No fee" : r.status === "settled" ? "Fee paid" : "Fee not paid yet"}</Tag>
              </div>
              {r.status === "settled" || owed(r) === 0 ? null : (
                <Fold title="The owner paid our fee"><div className="max-w-sm"><RunForm button="Mark as paid" run={(d) => act("fee_paid", { statementId: r.id, reference: text(d, "reference") }, "Fee marked as paid.")}><Field label="Bank reference" name="reference" required minLength={3} maxLength={80} /></RunForm></div></Fold>
              )}
            </li>
          ))}
        </ul>
      )}
      {flat.agreement?.status === "active" ? (
        <Fold title="Send this month's report">
          <div className="max-w-sm"><RunForm button="Send the report" run={(d) => act("send_report", { propertyId: flat.id, periodKey: text(d, "month") }, "The report is on the owner's page.")}><Field label="Month" name="month" type="month" required defaultValue={thisMonth()} max={thisMonth()} hint="Record rent and bills first. Send months in order: a sent report does not change, and earlier months cannot follow it." /></RunForm></div>
        </Fold>
      ) : null}
    </>
  );
}
