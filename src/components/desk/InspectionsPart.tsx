"use client";

import type { FlatFile } from "@/lib/flats";
import { useDesk } from "@/components/desk/context";
import { Field, Fold, PhotoRow, Pick, RunForm, Words } from "@/components/kit/ui";
import { files, saveFiles, text } from "@/components/kit/api";
import { day, say } from "@/components/kit/words";

export const CONDITIONS = [["good", "Good"], ["fair", "Fair, small marks"], ["defect", "Something needs fixing"], ["urgent_defect", "Something is dangerous or leaking"]] as const;

export function InspectionsPart({ flat }: { flat: FlatFile }) {
  const { act } = useDesk();
  const ready = flat.readiness_status === "ready";
  async function save(data: FormData) {
    const photoIds = await saveFiles("inspection_photo", flat.id, files(data, "photos"));
    await act("record_visit", { propertyId: flat.id, inspectionType: text(data, "type"), condition: text(data, "condition"), notes: text(data, "notes"), photoIds }, "Visit saved. The owner can see it.");
  }
  return (
    <>
      {flat.visits.length === 0 ? <p className="mb-4 text-muted">No visits recorded.</p> : (
        <ul className="mb-6 space-y-6">
          {flat.visits.slice(0, 6).map((v) => (
            <li key={v.id}>
              <p className="font-semibold">{say(v.inspection_type)}, {day(v.completed_at)}{v.inspector ? `, by ${v.inspector}` : ""}</p>
              {v.summary_notes ? <p className="mt-1 max-w-[70ch]">{v.summary_notes}</p> : null}
              <PhotoRow ids={v.photo_ids} of={say(v.inspection_type)} />
            </li>
          ))}
        </ul>
      )}
      <Fold title="Record a visit" open={!ready}>
        <RunForm button="Save the visit" run={save}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Pick label="Kind of visit" name="type" defaultValue={ready ? "preventive" : "readiness"} options={[["readiness", "Is it ready to rent?"], ["preventive", "Regular visit"]]} />
            <Pick label="Condition" name="condition" options={CONDITIONS} />
          </div>
          <Words label="What you saw" name="notes" required minLength={3} maxLength={1000} placeholder="Ran the taps, opened the windows. No damp. Meter 4312." />
          <Field label="Photos" name="photos" type="file" accept="image/*" multiple hint="Only the owner and staff see these" />
        </RunForm>
      </Fold>
    </>
  );
}
