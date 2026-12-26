"use client";

import { useState } from "react";
import type { ContactRecord } from "@/lib/people-records";
import { useDesk } from "@/components/desk/context";
import { Act, Field, Fold, Notice, RunForm, Tag, Pick } from "@/components/kit/ui";
import { call, messageOf, optional, text } from "@/components/kit/api";
import { day, say } from "@/components/kit/words";

function Record({ r, again }: { r: ContactRecord; again: () => Promise<void> }) {
  const { act, desk } = useDesk();
  const key = { kind: r.kind, recordId: r.id };
  const correct = async (d: FormData) => {
    await act("correct_contact", { ...key, fullName: text(d, "fullName"), email: optional(d, "email"), phone: optional(d, "phone"), bhk: Number(d.get("bhk")) || undefined, maxRentInr: Number(d.get("maxRent")) || undefined }, "Details saved.");
    await again();
  };
  return (
    <li className="border-t border-line py-6 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p><span className="font-semibold">{r.full_name}</span>, {[r.phone, r.email].filter(Boolean).join(", ") || "no contact"}</p>
        <Tag>{r.kind === "enquiry" ? say(r.status) : "Person on record"}</Tag>
      </div>
      <p className="text-muted">{r.kind === "enquiry" ? `${say(r.what)}, ${day(r.created_at)}${r.offers ? ". Said yes to hearing about other flats" : ""}` : say(r.what)}</p>
      <Fold title="Correct the details">
        <RunForm button="Save the details" look="plain" run={correct}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Name" name="fullName" required minLength={2} maxLength={120} defaultValue={r.full_name} />
            <Field label="Phone" name="phone" type="tel" maxLength={20} defaultValue={r.phone ?? ""} />
            <Field label="Email" name="email" type="email" defaultValue={r.email ?? ""} />
            {r.what === "tenant_enquiry" ? (
              <>
                <Pick label="Size wanted" name="bhk" defaultValue={r.needs_json?.bhk ?? ""} options={[["", "Not known"] as const, ...[1, 2, 3, 4, 5, 6].map((n) => [n, `${n} BHK`] as const)]} />
                <Field label="Most rent a month, ₹" name="maxRent" type="number" min={1} defaultValue={r.needs_json?.maxRentInr} />
              </>
            ) : null}
          </div>
        </RunForm>
      </Fold>
      {r.kind === "enquiry" ? (
        <div className="mt-3">
          <Act label={r.offers ? "Stop offers about other flats" : "They asked to hear about flats"} run={async () => { await act("set_offers", { leadId: r.id, wanted: !r.offers }, r.offers ? "No more offers will be written for them." : "They will be on the list when a flat fits."); await again(); }} />
        </div>
      ) : null}
      <div className="mt-3" hidden={!desk.manager}>
        <Act label="Erase this person" sure="Their name, phone, email and notes are removed from every record, and this cannot be undone. Remove them in Zoho by hand too." run={async () => { await act("erase_contact", key, "Erased."); await again(); }} />
      </div>
    </li>
  );
}

export function People() {
  const [found, setFound] = useState<{ q: string; records: ContactRecord[] } | null>(null);
  const [error, setError] = useState("");
  const load = async (q: string) => {
    try {
      const { records } = await call<{ records: ContactRecord[] }>("/api/v1/admin/people", { query: q });
      setFound({ q, records });
      setError("");
    } catch (err) {
      setError(messageOf(err));
    }
  };
  return (
    <div className="mt-6">
      <p className="mb-4 max-w-[65ch] text-muted">Find anyone by name, phone or email. Every record held about them is listed, so you can correct it, stop offers or erase it.</p>
      <div className="max-w-md">
        <RunForm button="Find" run={(d) => load(text(d, "q"))}><Field label="Name, phone or email" name="q" required minLength={2} defaultValue={found?.q} /></RunForm>
      </div>
      {error ? <Notice kind="err">{error}</Notice> : null}
      {found && found.records.length === 0 ? <p className="mt-6 text-muted">Nothing is held for that.</p> : null}
      {found ? <ul className="mt-6">{found.records.map((r) => <Record key={`${r.kind}-${r.id}`} r={r} again={() => load(found.q)} />)}</ul> : null}
    </div>
  );
}
