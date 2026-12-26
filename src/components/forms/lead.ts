export const FIELD_CLASS =
  "mt-1.5 block min-h-[48px] w-full rounded-md border border-[#A9B2A6] bg-white px-3.5 text-[16px] font-normal text-ink placeholder:text-[#767D73]";

type LeadResult = { ok: true } | { ok: false; message: string };

export async function submitLead(payload: Record<string, unknown>): Promise<LeadResult> {
  try {
    const res = await fetch("/api/v1/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      // Never leave the button on "Sending". The same key goes again, so a retry cannot make a second enquiry.
      signal: AbortSignal.timeout(20_000),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, message: data?.error?.message ?? "Your request was not sent. Check the form and send it again." };
    return { ok: true };
  } catch {
    return { ok: false, message: "Your request was not sent because the connection dropped. Send it again, or call us." };
  }
}
