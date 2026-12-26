"use client";

import { Profile, Summary } from "@/components/kit/dash";
import { flatTodos } from "@/lib/desk-todos";
import type { FollowUp } from "@/lib/follow-up";
import type { WaitingMessage } from "@/lib/messages";
import { useDesk } from "@/components/desk/context";
import { flatName } from "@/components/desk/names";
import { BUTTON } from "@/components/kit/look";
import { Act, Part, Tag } from "@/components/kit/ui";
import { rupees, say, whatsappTo } from "@/components/kit/words";

function Message({ m }: { m: WaitingMessage }) {
  const { act } = useDesk();
  return (
    <li className="grid gap-4 border-t border-line py-5 first:border-t-0 lg:grid-cols-[1fr_auto] lg:items-center">
      <div>
        <p className="font-semibold">{m.subject}, for {m.full_name}</p>
        <p className="mt-1"><Tag>{m.automatic ? "Automatic" : "Manual"}</Tag> <span className="text-sm text-muted">{m.note}</span></p>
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

const OUTCOMES = [["spoke", "We spoke"], ["no_answer", "No answer"], ["not_interested", "Not interested"]] as const;

function CallBack({ f }: { f: FollowUp }) {
  const { act } = useDesk();
  return (
    <li className="grid gap-4 border-t border-line py-5 first:border-t-0 lg:grid-cols-[1fr_auto] lg:items-center">
      <p><span className="font-semibold">{f.full_name}</span>, {say(f.reason).toLowerCase()}. {[f.phone, f.email].filter(Boolean).join(", ")}</p>
      <div className="flex flex-wrap gap-2">
        {f.phone ? <a href={`tel:${f.phone.replace(/[^\d+]/g, "")}`} className={BUTTON.main}>Call</a> : null}
        {f.phone ? <a href={whatsappTo(f.phone, `Hello ${f.full_name}, this is Ibhan Property Management.`)} target="_blank" rel="noopener noreferrer" className={BUTTON.plain}>WhatsApp</a> : null}
        {f.email ? <a href={`mailto:${f.email}?subject=${encodeURIComponent("Ibhan Property Management")}&body=${encodeURIComponent(`Hello ${f.full_name}, this is Ibhan Property Management.`)}`} className={BUTTON.plain}>Email</a> : null}
        {OUTCOMES.map(([outcome, label]) => <Act key={outcome} label={outcome === "not_interested" && f.reason === "moved_out" ? "No need to call" : label} run={() => act("close_follow_up", { followUpId: f.id, outcome }, outcome === "no_answer" ? "It comes back in two days." : "Done.")} />)}
      </div>
    </li>
  );
}

export function Today({ go }: { go: (tab: "Flats" | "Enquiries") => void }) {
  const { desk, openFlat } = useDesk();
  const all = desk.flats.flatMap((flat) => flatTodos(flat).map((todo) => ({ flat, todo })));
  const mine = all.filter((x) => !x.todo.waiting);
  const owed = desk.flats.flatMap((f) => f.rent).reduce((sum, r) => sum + Math.max(0, Number(r.amount_paise) - Number(r.paid_paise)), 0);
  const jump = (id: string) => () => document.getElementById(id)?.scrollIntoView();
  return (
    <>
      <Profile role={desk.manager ? "Manager" : "Team member"} figures={[
        ["Flats", desk.flats.length],
        ["Rented", desk.flats.filter((f) => f.tenancy).length],
        ["On the site", desk.flats.filter((f) => f.listing?.publication_state === "published").length],
        ["Rent still to come", rupees(owed)],
      ]} />
      <Summary tiles={[
        { label: "Messages to send", value: desk.messages.length, note: "Confirmations and reminders", onClick: jump("messages") },
        { label: "People to call back", value: desk.followUps.length, note: "Due now", onClick: jump("calls") },
        { label: "To do on flats", value: mine.length, note: "Waiting on you", onClick: mine.length ? jump("todo") : () => go("Flats") },
      ]} />
      <Part id="messages" title={`Messages to send${desk.messages.length ? ` (${desk.messages.length})` : ""}`}>
        <p className="mb-2 text-muted">Routine news and first reminders are automatic. Second and third rent reminders, notice to leave and offers of flats are yours to send.</p>
        {desk.messages.length === 0 ? <p className="text-muted">Nothing is waiting. Booking confirmations and reminders appear here.</p> : <ul>{[...desk.messages].sort((a, b) => Number(a.automatic) - Number(b.automatic)).map((m) => <Message key={m.id} m={m} />)}</ul>}
      </Part>
      <Part id="calls" title={`People to call back${desk.followUps.length ? ` (${desk.followUps.length})` : ""}`}>
        {desk.followUps.length === 0 ? <p className="text-muted">Nobody is due a call.</p> : <ul>{desk.followUps.map((f) => <CallBack key={f.id} f={f} />)}</ul>}
      </Part>
      <Part id="todo" title={`To do${mine.length ? ` (${mine.length})` : ""}`}>
        {all.length === 0 ? <p className="text-muted">Every flat is up to date.</p> : (
          <ul className="divide-y divide-line">
            {[...mine, ...all.filter((x) => x.todo.waiting)].map(({ flat, todo }, i) => (
              <li key={`${flat.id}-${i}`}>
                <button type="button" onClick={() => openFlat(flat.id, todo.part)} className="grid min-h-[56px] w-full gap-1 py-3 text-left hover:bg-leaf sm:grid-cols-[280px_1fr_auto] sm:items-center sm:px-3">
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
