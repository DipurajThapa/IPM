"use client";

import type { Agreement, FlatFile } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { OfferForm } from "@/components/desk/OfferForm";
import { LINK } from "@/components/kit/look";
import { Act, Facts, Field, Fold, Notice, RunForm, Words } from "@/components/kit/ui";
import { files, saveFiles, text } from "@/components/kit/api";
import { day, fee, rupees, say } from "@/components/kit/words";

function Proof({ flat }: { flat: FlatFile }) {
  const { act } = useDesk();
  const o = flat.owner!;
  if (o.verification_status === "verified") return null;
  const papers = flat.papers.filter((p) => p.classification === "verification_evidence");
  const check = (decision: string, done: string) => act("check_ownership", { ownershipId: o.ownership_id, decision }, done);
  return (
    <div className="mt-5 rounded-md border border-line p-5">
      <p className="font-semibold">Is this flat really theirs?</p>
      <p className="mt-1 text-muted">{papers.length ? "Open the paper they sent, such as a sale deed or tax bill, and check the name and the unit." : "They have not sent a paper yet. They can add it on their page, or you can add it under Papers."}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Act look="main" label="Yes, it is theirs" run={() => check("verified", "Ownership checked.")} />
        <Act label="Turn it down" sure="They lose access to this flat's page." run={() => check("rejected", "Ownership turned down.")} />
      </div>
    </div>
  );
}

function AgreementSteps({ flat, a }: { flat: FlatFile; a: Agreement }) {
  const { act } = useDesk();
  if (a.status === "active") return null;
  async function attach(data: FormData) {
    const [documentId] = await saveFiles("agreement", flat.id, files(data, "file"));
    await act("attach_agreement", { agreementId: a.id, documentId }, "Signed agreement added.");
  }
  return (
    <div className="mt-5 space-y-5">
      {a.signed_document_id ? null : (
        <RunForm button="Add the signed agreement" look={flat.owner?.verification_status === "verified" ? "main" : "plain"} run={attach}><Field label="Signed agreement, PDF or photo" name="file" type="file" accept="application/pdf,image/*" required /></RunForm>
      )}
      {a.signed_document_id && flat.owner?.verification_status === "verified" ? <Act look="brass" label="Start managing this flat" run={() => act("start_management", { agreementId: a.id }, "Management has started.")} /> : null}
    </div>
  );
}

function Reps({ flat }: { flat: FlatFile }) {
  const { act, giveLink } = useDesk();
  async function add(d: FormData) {
    const phone = text(d, "phone") || undefined;
    const { inviteToken } = await act<{ inviteToken: string | null }>("add_rep", { propertyId: flat.id, fullName: text(d, "fullName"), email: text(d, "email"), phone }, "Added.");
    if (inviteToken) giveLink({ token: inviteToken, phone, email: text(d, "email"), say: "Open this link to set your password and see the flat you look after with Ibhan:" });
  }
  return (
    <Fold title={`Someone acting for the owner (${flat.reps.length})`}>
      <p className="mb-3 max-w-[60ch] text-muted">Add a person only when the owner has asked for it. They see the flat and can say yes or no for the owner.</p>
      <ul className="mb-4 space-y-3">
        {flat.reps.filter((r) => r.verification_status !== "rejected").map((r) => (
          <li key={r.ownership_id} className="flex flex-wrap items-center justify-between gap-3">
            <span><span className="font-semibold">{r.full_name}</span>, {[r.phone, r.email].filter(Boolean).join(", ")}</span>
            <Act label="Remove" sure={`${r.full_name} can no longer open this flat.`} run={() => act("remove_rep", { ownershipId: r.ownership_id }, "Removed.")} />
          </li>
        ))}
      </ul>
      <RunForm button="Add this person" look="plain" run={add}>
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Name" name="fullName" required minLength={2} /><Field label="Email" name="email" type="email" required /><Field label="Phone" name="phone" type="tel" /></div>
      </RunForm>
    </Fold>
  );
}

function Keys({ flat }: { flat: FlatFile }) {
  const { act } = useDesk();
  return (
    <Fold title={`Keys (${flat.keys.length})`} open={flat.keys.length > 0}>
      <ul className="space-y-5">
        {flat.keys.map((k) => (
          <li key={k.id}>
            <p><span className="font-semibold">{k.label}</span> with {k.custody_holder ?? "nobody named"} since {day(k.updated_at)}</p>
            <div className="mt-2 max-w-sm">
              <RunForm button="Record who has it now" look="plain" run={(d) => act("move_keys", { assetId: k.id, propertyId: flat.id, custodyHolder: text(d, "holder") }, "Key record updated.")}>
                <Field label="Given to" name="holder" required minLength={2} maxLength={80} />
              </RunForm>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-6 max-w-xl">
        <RunForm button="Add this key set" run={(d) => act("add_keys", { propertyId: flat.id, label: text(d, "label"), custodyHolder: text(d, "holder") }, "Keys added.")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Which keys" name="label" required minLength={2} maxLength={80} placeholder="Main door, 2 keys" />
            <Field label="Who has them" name="holder" required minLength={2} maxLength={80} />
          </div>
        </RunForm>
      </div>
    </Fold>
  );
}

function Papers({ flat }: { flat: FlatFile }) {
  const { reload } = useDesk();
  const add = async (data: FormData) => { await saveFiles("verification_evidence", flat.id, files(data, "file")); await reload(); };
  return (
    <Fold title={`Papers (${flat.papers.length})`}>
      <ul className="mb-6 space-y-2">
        {flat.papers.map((p) => <li key={p.id}><a href={`/api/v1/documents/${p.id}`} target="_blank" rel="noopener noreferrer" className={LINK}>{say(p.classification)}: {p.original_filename}</a>, {day(p.created_at)}</li>)}
      </ul>
      <RunForm button="Add proof of ownership" look="plain" done="Paper added." run={add}><Field label="Sale deed, tax bill or society letter" name="file" type="file" accept="application/pdf,image/*" required /></RunForm>
    </Fold>
  );
}

export function OwnerPart({ flat }: { flat: FlatFile }) {
  const { act, giveLink } = useDesk();
  const { owner, agreement: a } = flat;
  async function newLink() {
    const { inviteToken } = await act<{ inviteToken: string }>("owner_link", { propertyId: flat.id }, "New link made. It is at the top of this page.");
    giveLink({ token: inviteToken, phone: owner?.phone, email: owner?.email, say: "Open this link to set your password and see your flat with Ibhan:" });
  }
  return (
    <>
      {owner ? <Facts rows={[["Owner", owner.full_name], ["Contact", [owner.phone, owner.email].filter(Boolean).join(", ") || "None"], ["Login", owner.has_login ? "Set up" : "Not opened yet"], ["Ownership", owner.verification_status === "verified" ? "Checked" : "Not checked yet"]]} /> : <p className="text-muted">No owner is linked yet.</p>}
      {a ? (
        <div className="mt-6">
          <Facts rows={[
            ["Agreement", say(a.status)], ["Service", say(a.service_scope)], ["Fee", fee(a)], ["Fee for finding a tenant", rupees(a.placement_fee_paise)], ["Regular visits", say(a.visit_frequency)],
            ["Accepted", a.accepted_at ? `${a.accepted_name}, ${day(a.accepted_at)}` : "Not yet"],
          ]} />
        </div>
      ) : null}
      {owner ? <Proof flat={flat} /> : null}
      {a ? <AgreementSteps flat={flat} a={a} /> : null}
      {owner ? <div className="mt-5"><Act label={owner.has_login ? "Password reset link" : "New login link"} run={newLink} /></div> : null}
      <div className="mt-6">
        {a?.status === "active" ? null : <Fold title={a ? "Change the offer" : "Prepare an offer"} open={!a}><OfferForm flat={flat} /></Fold>}
        {owner?.verification_status === "verified" ? <Reps flat={flat} /> : null}
        <Keys flat={flat} />
        <Papers flat={flat} />
        {a?.status === "active" ? (
          <Fold title="Stop managing this flat">
            <Notice kind="err">This ends the agreement and takes the flat off the site. It cannot be done while a tenant lives there.</Notice>
            <div className="mt-4 max-w-xl"><RunForm button="End the agreement" look="plain" run={(d) => act("end_management", { propertyId: flat.id, ownerPersonId: a.owner_person_id, reason: text(d, "reason") }, "The agreement has ended.")}><Words label="Why" name="reason" required minLength={3} /></RunForm></div>
          </Fold>
        ) : null}
      </div>
    </>
  );
}
