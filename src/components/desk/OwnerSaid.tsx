"use client";

import { useDesk } from "@/components/desk/context";
import { Field, Fold, Pick, RunForm } from "@/components/kit/ui";
import { text } from "@/components/kit/api";

/** For owners who answer by phone or WhatsApp. The note says how they answered. */
export function OwnerSaid({ target, id }: { target: "quote" | "application" | "listing"; id: string }) {
  const { act } = useDesk();
  return (
    <div className="mt-4">
      <Fold title="The owner answered by phone or WhatsApp">
        <RunForm button="Write down the answer" look="plain" run={(d) => act("owner_answer", { target, id, decision: text(d, "decision"), note: text(d, "note") }, "The owner's answer is saved.")}>
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Pick label="They said" name="decision" options={[["approved", "Yes"], ["declined", "No"]]} />
            <Field label="How and when" name="note" required minLength={3} maxLength={500} placeholder="WhatsApp, 25 Dec, 4 pm" />
          </div>
        </RunForm>
      </Fold>
    </div>
  );
}
