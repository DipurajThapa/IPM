"use client";

import type { Applicant, FlatFile } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { OwnerSaid } from "@/components/desk/OwnerSaid";
import { Act, Fold, RunForm, Tag, Words } from "@/components/kit/ui";
import { text } from "@/components/kit/api";
import { day, moment, rupees, say } from "@/components/kit/words";

const URL = "/api/v1/applications";

function Person({ a }: { a: Applicant }) {
  const { act, post } = useDesk();
  const open = ["submitted", "under_review"].includes(a.status);
  const decide = (decision: string, done: string) => post(URL, { action: "decide", applicationId: a.id, decision }, done);
  return (
    <li className="border-t border-line py-6 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p><span className="font-semibold">{a.applicant_name}</span>, {[a.phone, a.email].filter(Boolean).join(", ")}</p>
        <Tag>{a.owner_decision === "approved" && open ? "Owner said yes" : a.owner_decision === "declined" && open ? "Owner said no" : say(a.status)}</Tag>
      </div>
      <p className="mt-1 text-muted">Offers {rupees(a.proposed_rent_paise)} a month from {day(a.proposed_move_in)}{a.status === "accepted" && a.reservation_expires_at ? `. The flat is held until ${moment(a.reservation_expires_at)}` : ""}</p>
      {a.paper_ids.length ? <p className="mt-2">Their papers: {a.paper_ids.map((id, i) => <a key={id} href={`/api/v1/documents/${id}`} target="_blank" rel="noopener noreferrer" className="mr-3 font-semibold text-pine underline underline-offset-4">paper {i + 1}</a>)}</p> : null}
      {a.contact_note ? <p className="mt-2">{a.contact_note}</p> : null}
      {a.owner_note ? <p className="mt-2">Owner&apos;s note: {a.owner_note}</p> : null}
      {open && !a.sent_to_owner_at ? (
        <div className="mt-4 max-w-2xl">
          <RunForm button="Send to the owner" run={(d) => act("send_to_owner", { target: "application", id: a.id, summary: text(d, "summary") }, "Sent to the owner.")}>
            <Words label="What the owner should know" name="summary" required minLength={10} maxLength={1000} placeholder="Works at a bank in Behala. ID and salary slips checked. Family of three, no pets." />
          </RunForm>
        </div>
      ) : null}
      {open && a.sent_to_owner_at && !a.owner_decision ? <OwnerSaid target="application" id={a.id} version={a.version} /> : null}
      {open ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {a.owner_decision === "approved" ? <Act look="brass" label="Accept and hold the flat for 3 days" run={() => decide("accept", "Accepted. The flat is held for three days.")} /> : null}
          <Act label="Turn down" sure="Call the applicant to tell them." run={() => decide("reject", "Application turned down.")} />
        </div>
      ) : null}
      {a.status === "accepted" ? <div className="mt-4"><Act label="Release the hold" sure="The flat becomes free. The listing stays paused until you publish it." run={() => act("release_reservation", { applicationId: a.id }, "The hold is released.")} /></div> : null}
    </li>
  );
}

export function ApplicantsPart({ flat }: { flat: FlatFile }) {
  const now = flat.applicants.filter((a) => ["submitted", "under_review", "accepted"].includes(a.status));
  const over = flat.applicants.filter((a) => !now.includes(a));
  return (
    <>
      {now.length ? <ul>{now.map((a) => <Person key={a.id} a={a} />)}</ul> : <p className="text-muted">Nobody is waiting for an answer.</p>}
      {over.length ? <div className="mt-4"><Fold title={`Earlier applicants (${over.length})`}><ul>{over.map((a) => <Person key={a.id} a={a} />)}</ul></Fold></div> : null}
    </>
  );
}
