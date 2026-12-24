export const FIELD_CLASS =
  "mt-1.5 block min-h-[48px] w-full rounded-md border border-[#A9B2A6] bg-white px-3.5 text-base font-normal text-ink placeholder:text-[#767D73]";

type LeadResult = { ok: true; leadId: string } | { ok: false; message: string };

export async function submitLead(payload: Record<string, unknown>): Promise<LeadResult> {
  try {
    const res = await fetch("/api/v1/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, message: data?.error?.message ?? "Your request was not sent. Check the form and send it again." };
    return { ok: true, leadId: data.leadId };
  } catch {
    return { ok: false, message: "Your request was not sent because the connection dropped. Send it again, or call us." };
  }
}
