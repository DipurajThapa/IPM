"use client";

import { useDesk } from "@/components/desk/context";
import { Field, Fold, Pick, RunForm } from "@/components/kit/ui";
import { text } from "@/components/kit/api";

interface Props { target: "quote" | "application" | "listing" | "renewal" | "tenant" | "tenant_bill" | "unused_rent"; id: string; version?: number; after?: () => void }
/** For owners who answer by phone or WhatsApp. The note says how they answered. */
export function OwnerSaid({ target, id, version, after }: Props) {
  const { act } = useDesk();
  return (
    <div className="mt-4">
      <Fold title="The owner answered by phone or WhatsApp">
        <RunForm button="Write down the answer" look="plain" run={async (d) => { await act("owner_answer", { target, id, version, decision: text(d, "decision"), note: text(d, "note") }, "The owner's answer is saved."); after?.(); }}>
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Pick label="They said" name="decision" options={[["approved", "Yes"], ["declined", "No"]]} />
            <Field label="How and when" name="note" required minLength={3} maxLength={500} placeholder="WhatsApp, 25 Dec, 4 pm" />
          </div>
        </RunForm>
      </Fold>
    </div>
  );
}
