"use client";

import type { RentMonth } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { Act, Field, RunForm, Tag } from "@/components/kit/ui";
import { optional, paise, text } from "@/components/kit/api";
import { day, month, rupees, say, thisMonth, today } from "@/components/kit/words";

export const leftOf = (r: RentMonth) => Number(r.amount_paise) - Number(r.paid_paise);

export function RentRows({ rent }: { rent: RentMonth[] }) {
  const { act } = useDesk();
  if (rent.length === 0) return <p className="text-muted">No rent is due yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {rent.slice(0, 12).map((r) => {
        const left = leftOf(r);
        return (
          <li key={r.id} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span><span className="font-semibold">{month(r.period_key)}</span>: {rupees(r.paid_paise)} of {rupees(r.amount_paise)}, due {day(r.due_date)}</span>
              <Tag strong={left > 0 && r.due_date < today()}>{left <= 0 ? "Paid" : r.due_date < today() ? `Late, ${rupees(left)} left` : say(r.status)}</Tag>
            </div>
            {r.payments.map((p) => (
              <div key={p.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 text-muted">
                <span>{rupees(p.amount_paise)} on {day(p.received_at)}, {p.system ? p.reference : `reference ${p.reference}`}</span>
                {p.system ? null : <Act label="Undo this payment" sure="Use this for a payment typed by mistake. Everything it paid shows as due again." run={() => act("undo_payment", { paymentId: p.id, reason: "Typed by mistake" }, "Payment undone. The rent shows as due again.")} />}
              </div>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

/** The month after the newest one written down, or this month when there is none. */
function nextMonth(rent: RentMonth[]): string {
  if (!rent[0]) return thisMonth();
  const [year, m] = rent[0].period_key.split("-").map(Number);
  return new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 7);
}

/** Starts with the oldest month still owed and exactly what is left on it. With nothing owed, the next month. */
export function RecordRent({ tenancyId, rent, monthly, starts }: { tenancyId: string; rent: RentMonth[]; monthly?: number; starts?: string }) {
  const { act } = useDesk();
  const owed = rent.filter((r) => leftOf(r) > 0).at(-1);
  // Before the first month is written down, the sum depends on the start day, so none is suggested.
  const amount = owed ? leftOf(owed) : rent.length ? monthly : undefined;
  const firstMonth = starts && starts.slice(0, 7) > thisMonth() ? starts.slice(0, 7) : nextMonth(rent);
  return (
    <RunForm key={`${owed?.id}-${amount}-${rent[0]?.id}`} button="Record the rent" run={(d) => act("record_rent", { tenancyId, periodKey: text(d, "month"), amountPaise: paise(d, "amount"), reference: text(d, "reference"), receivedOn: optional(d, "on") }, "Rent recorded.")}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="For which month" name="month" type="month" required defaultValue={owed?.period_key ?? firstMonth} />
        <Field label="Amount, ₹" name="amount" type="number" min={1} step="any" required defaultValue={amount ? amount / 100 : undefined} />
        <Field label="Bank reference" name="reference" required minLength={3} maxLength={80} />
        <Field label="Date it arrived" name="on" type="date" max={today()} defaultValue={today()} />
      </div>
    </RunForm>
  );
}
