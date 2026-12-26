"use client";

import { useState } from "react";
import type { DeskVisit } from "@/lib/desk";
import { visitSlots } from "@/lib/visit-times";
import { useDesk } from "@/components/desk/context";
import { BUTTON } from "@/components/kit/look";
import { Act, Fold, Pick, RunForm, Tag } from "@/components/kit/ui";
import { text } from "@/components/kit/api";
import { moment, say, whatsappTo } from "@/components/kit/words";

const URL = "/api/v1/admin/visits";

function Visit({ v, now }: { v: DeskVisit; now: number }) {
  const { post, desk, giveLink } = useDesk();
  const booked = v.status === "scheduled";
  const past = new Date(v.start_at).getTime() <= now;
  const taken = new Set(desk.visits.filter((o) => o.property_id === v.property_id && o.status === "scheduled").map((o) => new Date(o.start_at).getTime()));
  const close = (outcome: string, done: string) => post(URL, { action: "close", visitId: v.id, outcome }, done);
  async function newLink() {
    const { manageToken } = await post<{ manageToken: string }>(URL, { action: "new_link", visitId: v.id }, "New link made. It is at the top of this page.");
    giveLink({ path: "/visit", token: manageToken, phone: v.phone, email: v.email, say: "Open this link to move or cancel your visit:" });
  }
  return (
    <li className="border-t border-line py-6 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-normal">{moment(v.start_at)}</h2>
          <p>{v.full_name ?? "No name"} is seeing {v.unit ? `${v.unit}, ` : ""}{v.title}</p>
        </div>
        <Tag strong={booked && past}>{booked && past ? "Did they come?" : say(v.status)}</Tag>
      </div>
      <div className="mt-4 flex flex-wrap items-start gap-2">
        {v.phone ? <a href={`tel:${v.phone.replace(/[^\d+]/g, "")}`} className={BUTTON.main}>Call {v.phone}</a> : null}
        {v.phone ? <a href={whatsappTo(v.phone, `Hello ${v.full_name ?? ""}, this is Ibhan about your visit on ${moment(v.start_at)}.`)} target="_blank" rel="noopener noreferrer" className={BUTTON.plain}>WhatsApp</a> : null}
        {v.email ? <a href={`mailto:${v.email}?subject=${encodeURIComponent("Your visit with Ibhan")}&body=${encodeURIComponent(`Hello ${v.full_name ?? ""}, this is Ibhan about your visit on ${moment(v.start_at)}.`)}`} className={BUTTON.plain}>Email</a> : null}
        {booked && past ? <Act label="They came" run={() => close("attended", "Saved. A follow-up message is ready under Today.")} /> : null}
        {booked && past ? <Act label="They did not come" run={() => close("missed", "Saved. A follow-up message is ready under Today.")} /> : null}
        {booked && !past ? <Act label="Cancel the visit" sure="The hour becomes free and a message is written for the renter." run={() => close("cancelled", "Visit cancelled. Tell the renter from Today.")} /> : null}
        {booked && !past ? <Act label="New private link" sure="Their old link stops working." run={newLink} /> : null}
      </div>
      {booked && !past ? (
        <Fold title="Move to another time">
          <RunForm button="Move the visit" run={(d) => post(URL, { action: "move", visitId: v.id, startAt: text(d, "startAt") }, "Visit moved. Tell the renter from Today.")}>
            <Pick label="New time" name="startAt" className="max-w-sm" options={visitSlots(now, 14).filter((s) => !taken.has(s)).map((s) => [new Date(s).toISOString(), moment(new Date(s))])} />
          </RunForm>
        </Fold>
      ) : null}
    </li>
  );
}

export function RenterVisits() {
  const { desk } = useDesk();
  const [now] = useState(() => Date.now());
  const booked = desk.visits.filter((v) => v.status === "scheduled").sort((a, b) => +new Date(a.start_at) - +new Date(b.start_at));
  const over = desk.visits.filter((v) => v.status !== "scheduled");
  return (
    <div className="mt-6">
      {booked.length === 0 ? <p className="text-lg text-muted">No visits are booked. They appear here when a renter picks a time on a flat&apos;s page.</p> : <ul>{booked.map((v) => <Visit key={v.id} v={v} now={now} />)}</ul>}
      {over.length ? <Fold title={`Earlier visits (${over.length})`}><ul>{over.map((v) => <Visit key={v.id} v={v} now={now} />)}</ul></Fold> : null}
    </div>
  );
}
