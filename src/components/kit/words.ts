type When = string | Date;
const INDIA = "Asia/Kolkata";

export const rupees = (paise: string | number | null | undefined) => {
  const amount = Number(paise ?? 0) / 100;
  return `${amount < 0 ? "-" : ""}₹${Math.abs(amount).toLocaleString("en-IN")}`;
};
export const day = (when: When) => new Date(when).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: INDIA });
export const moment = (when: When) => new Date(when).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: INDIA });
export const month = (key: string) => new Date(`${key}-15T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: INDIA });
export const thisMonth = () => today().slice(0, 7);

const WORDS: Record<string, string> = {
  unfurnished: "Unfurnished", semi_furnished: "Semi-furnished", fully_furnished: "Fully furnished",
  full_management: "Full management", leasing_only: "Finding a tenant only", maintenance_only: "Looking after the flat only",
  fortnightly: "Every two weeks", monthly: "Every month", none: "No regular visits",
  occupied: "Rented", ready: "Ready", vacant_not_ready: "Empty, not ready", unverified: "New", reserved: "Held for a tenant",
  draft: "Draft", published: "On the site", paused: "Paused", withdrawn: "Taken off the site",
  submitted: "New", under_review: "With the owner", accepted: "Accepted", moved_in: "Moved in", expired: "Closed", let: "Rented out", rejected: "Turned down", validated: "Checked", qualified: "Ready to offer",
  contact_scheduled: "Visit booked", converted: "Now a client", lost: "Not going ahead",
  scheduled: "Booked", attended: "Came", missed: "Did not come", cancelled: "Cancelled",
  assigned: "Waiting for a date", in_progress: "Being done", completed: "Finished", declined: "Cannot come", closed: "Done", triaged: "Checked", open: "New",
  readiness: "Readiness visit", preventive: "Regular visit", move_in: "Move-in", move_out: "Move-out",
  move_in_pending: "Waiting for the owner", voided: "Not confirmed",
  due: "Due", partial: "Part paid", paid: "Paid", overdue: "Late", waived: "Waived",
  owner_management: "Wants a flat managed", rent_out: "Wants to rent out a flat", tenant_enquiry: "Looking for a flat", vendor_empanelment: "Wants repair work", general: "General question",
  website_owner: "Owner form", website_tenant: "Rental pages", website_vendor: "Repairer form", website_contact: "Contact page", website_assistant: "Website assistant", manual: "Added by staff",
  standard: "Can wait a few days", urgent: "Urgent", emergency: "Emergency", active: "Running", notice: "Notice given", pending_signature: "Offer sent",
  missed_visit: "Missed a visit", not_chosen: "Did not get the flat", moved_out: "Has moved out", quiet_enquiry: "Looking, no contact for a week", asked_again: "Stopped messages, then ticked offers again. Confirm using only the contact shown",
  agreement: "Agreement", verification_evidence: "Proof of ownership", invoice: "Bill", statement: "Report", other: "Paper",
};
/** Plain words for the short codes in the database. */
export const say = (code: string | null | undefined) => (code ? WORDS[code] ?? code.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()) : "");

export const fee = (a: { fee_type: string; fee_value: number }) => (a.fee_type === "percentage" ? `${Number(a.fee_value)}% of the rent each month` : `${rupees(a.fee_value)} each month`);

export const visits = (booked: number, done: number) => `${booked} ${booked === 1 ? "visit" : "visits"} booked, ${done} done`;

/** Opens WhatsApp to this person with the words filled in. Staff press send themselves. */
export function whatsappTo(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(message)}`;
}

export const TRADES = ["plumbing", "electrical", "carpentry", "appliance", "painting", "cleaning"].map((t) => [t, say(t)] as const);
