"use client";

import { flatTodos } from "@/lib/desk-todos";
import type { WaitingMessage } from "@/lib/messages";
import { useDesk } from "@/components/desk/context";
import { flatName } from "@/components/desk/names";
import { BUTTON } from "@/components/kit/look";
import { Act, Part, Tag } from "@/components/kit/ui";
import { rupees, whatsappTo } from "@/components/kit/words";

function Message({ m }: { m: WaitingMessage }) {
  const { act } = useDesk();
  return (
    <li className="grid gap-4 border-t border-line py-5 first:border-t-0 lg:grid-cols-[1fr_auto] lg:items-center">
      <div>
        <p className="font-semibold">{m.subject}, for {m.full_name}</p>
        <p className="mt-1 max-w-[70ch] text-muted">{m.body}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {m.phone ? <a href={whatsappTo(m.phone, m.body)} target="_blank" rel="noopener noreferrer" className={BUTTON.main}>Open WhatsApp</a> : null}
        {m.email ? <a href={`mailto:${m.email}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`} className={BUTTON.plain}>Open email</a> : null}
        <Act label="Mark as sent" run={() => act("settle_message", { messageId: m.id, result: "delivered" }, "Marked as sent.")} />
        <Act label="Skip" run={() => act("settle_message", { messageId: m.id, result: "suppressed" }, "Skipped.")} />
      </div>
    </li>
  );
}

export function Today() {
  const { desk, openFlat } = useDesk();
  const all = desk.flats.flatMap((flat) => flatTodos(flat).map((todo) => ({ flat, todo })));
  const mine = all.filter((x) => !x.todo.waiting);
  const owed = desk.flats.flatMap((f) => f.rent).reduce((sum, r) => sum + Math.max(0, Number(r.amount_paise) - Number(r.paid_paise)), 0);
  const figures = [
    ["Flats", desk.flats.length],
    ["Rented", desk.flats.filter((f) => f.tenancy).length],
    ["On the site", desk.flats.filter((f) => f.listing?.publication_state === "published").length],
    ["Rent still to come", rupees(owed)],
  ];
  return (
    <>
      <dl className="mt-6 flex flex-wrap gap-x-12 gap-y-4 rounded-lg bg-leaf px-6 py-5">
        {figures.map(([name, value]) => <div key={name}><dt className="text-sm text-muted">{name}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}
      </dl>
      <Part title={`Messages to send${desk.messages.length ? ` (${desk.messages.length})` : ""}`}>
        {desk.messages.length === 0 ? <p className="text-muted">Nothing is waiting. Booking confirmations and reminders appear here.</p> : <ul>{desk.messages.map((m) => <Message key={m.id} m={m} />)}</ul>}
      </Part>
      <Part title={`To do${mine.length ? ` (${mine.length})` : ""}`}>
        {all.length === 0 ? <p className="text-muted">Every flat is up to date.</p> : (
          <ul className="divide-y divide-line">
            {[...mine, ...all.filter((x) => x.todo.waiting)].map(({ flat, todo }, i) => (
              <li key={`${flat.id}-${i}`}>
                <button type="button" onClick={() => openFlat(flat.id)} className="grid min-h-[56px] w-full gap-1 py-3 text-left hover:bg-leaf sm:grid-cols-[280px_1fr_auto] sm:items-center sm:px-3">
                  <span className="font-semibold">{flatName(flat)}</span>
                  <span>{todo.text}</span>
                  {todo.waiting ? <span><Tag>Waiting</Tag></span> : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Part>
    </>
  );
}
