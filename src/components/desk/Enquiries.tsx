"use client";

import { useState } from "react";
import { describeNeeds, missingNeeds } from "@/lib/renter-needs";
import type { DeskLead } from "@/lib/desk";
import { AddEnquiry } from "@/components/desk/AddEnquiry";
import { useDesk } from "@/components/desk/context";
import { flatName } from "@/components/desk/names";
import { OfferForm } from "@/components/desk/OfferForm";
import { BUTTON } from "@/components/kit/look";
import { Act, Fold, Notice, Pick, RunForm, Tag } from "@/components/kit/ui";
import { text } from "@/components/kit/api";
import { moment, rupees, say, whatsappTo } from "@/components/kit/words";

/** Staff joined it to another one. Until then a repeat contact is an open enquiry like any other. */
const isJoined = (l: DeskLead) => Boolean(l.duplicate_of_lead_id) && l.status === "withdrawn";
const DONE = ["converted", "lost", "withdrawn"];
const OWNER_INTENTS = ["owner_management", "rent_out"];

function RenterHelp({ lead }: { lead: DeskLead }) {
  const { desk, openFlat } = useDesk();
  const n = lead.needs_json;
  const missing = missingNeeds(n);
  const fits = desk.flats.filter((f) => f.listing?.publication_state === "published" && (!n.bhk || f.bhk === n.bhk) && (!n.maxRentInr || Number(f.listing.monthly_rent_paise) <= n.maxRentInr * 100));
  return (
    <div className="mt-3 space-y-1">
      {describeNeeds(n) ? <p><span className="font-semibold">Wants:</span> {describeNeeds(n)}</p> : null}
      {missing.length ? <p><span className="font-semibold">Still to ask:</span> {missing.join(", ")}</p> : null}
      {fits.length ? (
        <p><span className="font-semibold">Flats on the site that fit:</span>{" "}
          {fits.slice(0, 5).map((f, i) => <span key={f.id}>{i ? ", " : ""}<button type="button" onClick={() => openFlat(f.id)} className="text-pine underline underline-offset-4">{flatName(f)} at {rupees(f.listing!.monthly_rent_paise)}</button></span>)}
        </p>
      ) : null}
    </div>
  );
}

function Lead({ lead }: { lead: DeskLead }) {
  const { desk, post } = useDesk();
  const move = (nextStatus: string, done: string) => post(`/api/v1/leads/${lead.id}`, { action: "qualify", nextStatus, expectedVersion: lead.version }, done);
  const others = desk.leads.filter((l) => l.id !== lead.id && !isJoined(l)).sort((a, b) => Number(b.id === lead.duplicate_of_lead_id) - Number(a.id === lead.duplicate_of_lead_id));
  const open = !DONE.includes(lead.status);
  const hello = `Hello ${lead.full_name}, this is Ibhan Property Management. Thank you for writing to us.`;
  return (
    <li className="border-t border-line py-7 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-normal">{lead.full_name}</h2>
          <p className="text-muted">{say(lead.intent)}. {say(lead.source)}, {moment(lead.created_at)}.</p>
        </div>
        <Tag strong={lead.status === "submitted"}>{isJoined(lead) ? "Joined to another enquiry" : say(lead.status === "submitted" ? "open" : lead.status)}</Tag>
      </div>
      {lead.property_summary ? <p className="mt-3">{lead.property_summary}</p> : null}
      {lead.notes ? <p className="mt-3 max-w-[75ch] whitespace-pre-line">{lead.notes}</p> : null}
      {lead.intent === "tenant_enquiry" ? <RenterHelp lead={lead} /> : null}
      <div className="mt-4 flex flex-wrap items-start gap-2">
        {lead.phone ? <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className={BUTTON.main}>Call {lead.phone}</a> : null}
        {lead.phone ? <a href={whatsappTo(lead.phone, hello)} target="_blank" rel="noopener noreferrer" className={BUTTON.plain}>WhatsApp</a> : null}
        {lead.email ? <a href={`mailto:${lead.email}?subject=Your%20enquiry%20to%20Ibhan&body=${encodeURIComponent(hello)}`} className={BUTTON.plain}>{lead.email}</a> : null}
        {lead.status === "submitted" ? <Act label="Mark as spoken to" run={() => move("validated", "Marked as spoken to.")} /> : null}
        {open ? <Act label="Close this enquiry" sure="It will be marked as not going ahead." run={() => move("lost", "Enquiry closed.")} /> : null}
      </div>
      {open && OWNER_INTENTS.includes(lead.intent) ? <div className="mt-4"><Fold title="Prepare an offer for this owner"><OfferForm lead={lead} /></Fold></div> : null}
      {open && others.length ? (
        <Fold title={lead.duplicate_of_lead_id ? "This phone or email wrote before" : "Did this person write before?"}>
          <RunForm button="Join the two" look="plain" run={(d) => post(`/api/v1/leads/${lead.id}`, { action: "merge", canonicalLeadId: text(d, "other"), reason: "Same person" }, "The two enquiries are joined.")}>
            <Pick label="Their first enquiry" name="other" options={others.map((l) => [l.id, `${l.full_name}, ${l.phone ?? l.email}, ${say(l.intent).toLowerCase()}`])} />
          </RunForm>
        </Fold>
      ) : null}
    </li>
  );
}

export function Enquiries() {
  const { desk } = useDesk();
  const [who, setWho] = useState("open");
  const shown = desk.leads.filter((l) => {
    const open = !DONE.includes(l.status);
    if (who === "all") return true;
    if (who === "owners") return open && OWNER_INTENTS.includes(l.intent);
    if (who === "renters") return open && l.intent === "tenant_enquiry";
    return open;
  });
  return (
    <div className="mt-6">
      {desk.crmConnected ? null : <Notice kind="ok">Zoho is not connected yet. Every enquiry is saved here and will go to Zoho once it is.</Notice>}
      <AddEnquiry />
      <Pick label="Show" value={who} onChange={(e) => setWho(e.target.value)} className="mt-5 max-w-xs" options={[["open", "All open enquiries"], ["owners", "Owners"], ["renters", "Renters"], ["all", "Everything, with closed ones"]]} />
      {shown.length === 0 ? <p className="mt-8 text-lg text-muted">No enquiries here.</p> : <ul className="mt-4">{shown.map((l) => <Lead key={l.id} lead={l} />)}</ul>}
    </div>
  );
}
