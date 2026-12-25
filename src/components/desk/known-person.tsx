import { useState } from "react";
import { codeOf } from "@/components/kit/api";
import { Pick } from "@/components/kit/ui";

/** When an email is already saved with another name or phone, asks staff which details to keep before sending again. */
export function useKnownPerson() {
  const [asking, setAsking] = useState(false);
  async function guard<T>(send: () => Promise<T>): Promise<T> {
    try {
      return await send();
    } catch (err) {
      if (codeOf(err) === "PERSON_DETAILS_DIFFER") setAsking(true);
      throw err;
    }
  }
  const field = asking ? <Pick className="block max-w-md" label="Which name and phone are right?" name="savedDetails" options={[["keep", "Keep the ones already saved"], ["replace", "Use the ones typed here"]]} /> : null;
  return { field, guard };
}
