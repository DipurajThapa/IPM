import type { FlatFile } from "@/lib/flats";
import { month } from "@/components/kit/words";

const DAY = 24 * 60 * 60 * 1000;
const VISIT_GAP_DAYS: Record<string, number> = { fortnightly: 14, monthly: 31 };
const RECHECK_LISTING_DAYS = 14;

export type FlatPart = "owner" | "visits" | "listing" | "applicants" | "tenant" | "repairs" | "reports";
export interface Todo { text: string; part: FlatPart; waiting?: true }

const older = (when: string | Date | null | undefined, days: number, now: number) => !when || now - new Date(when).getTime() > days * DAY;

function startTodo(f: FlatFile): Todo | null {
  const a = f.agreement;
  if (a?.status === "active") return null;
  if (!a) return { text: "Prepare an offer for the owner", part: "owner" };
  if (!a.accepted_at && !a.signed_document_id) return { text: "Waiting for the owner to accept the offer", part: "owner", waiting: true };
  if (f.owner?.verification_status !== "verified") return { text: "Check the proof of ownership", part: "owner" };
  if (!a.signed_document_id) return { text: "Add the signed agreement", part: "owner" };
  return { text: "Start managing this flat", part: "owner" };
}

function listingTodo(f: FlatFile, now: number): Todo | null {
  if (f.tenancy || f.agreement?.service_scope === "maintenance_only") return null;
  if (f.readiness_status !== "ready") return { text: "Visit the flat and record that it is ready", part: "visits" };
  const l = f.listing;
  if (!l || ["withdrawn", "let"].includes(l.publication_state)) return { text: "Write the listing", part: "listing" };
  if (l.publication_state === "published") return older(l.last_verified_at, RECHECK_LISTING_DAYS, now) ? { text: "Check the flat is still free at this rent", part: "listing" } : null;
  if (l.publication_state === "reserved") return { text: "Move the accepted tenant in", part: "tenant" };
  if (l.owner_decision === "declined") return { text: "The owner said no to the listing. Change it and send it again", part: "listing" };
  if (l.owner_decision !== "approved") {
    return l.sent_to_owner_at ? { text: "Waiting for the owner to approve the listing", part: "listing", waiting: true } : { text: "Send the listing to the owner", part: "listing" };
  }
  return { text: "Publish the listing", part: "listing" };
}

function applicantTodos(f: FlatFile): Todo[] {
  return f.applicants.flatMap((a): Todo[] => {
    if (!["submitted", "under_review"].includes(a.status)) return [];
    if (!a.sent_to_owner_at) return [{ text: `Check ${a.applicant_name}'s papers and tell the owner`, part: "applicants" }];
    if (!a.owner_decision) return [{ text: `Waiting for the owner's answer on ${a.applicant_name}`, part: "applicants", waiting: true }];
    return [{ text: a.owner_decision === "approved" ? `Accept ${a.applicant_name} and hold the flat` : `Tell ${a.applicant_name} the owner said no`, part: "applicants" }];
  });
}

function repairTodos(f: FlatFile, now: number): Todo[] {
  return f.repairs.flatMap((r): Todo[] => {
    if (["closed", "cancelled", "resolved"].includes(r.status)) return [];
    const late = r.sla_due_at && new Date(r.sla_due_at).getTime() < now;
    const flag = `${late ? (now - new Date(r.sla_due_at!).getTime() > DAY ? "Overdue more than a day, the manager must chase it. " : "Overdue. ") : ""}${r.priority === "emergency" ? "Emergency. " : ""}`;
    const what = r.description.slice(0, 60);
    if (r.status === "reopened" && r.work_status === "completed") return [{ text: `${flag}Not fixed. Get a new price: ${what}`, part: "repairs" }];
    if (r.work_status === "declined") return [{ text: `${flag}The repairer cannot come. Choose another: ${what}`, part: "repairs" }];
    if (!r.quote_id || r.quote_status === "rejected" || r.quote_status === "superseded") return [{ text: `${flag}Get a price: ${what}`, part: "repairs" }];
    if (r.quote_status === "submitted") return [{ text: `${flag}Waiting for the owner to approve the price: ${what}`, part: "repairs", waiting: true }];
    if (r.work_status === "qa_pending") return [{ text: `${flag}The repairer says it is done. Check and record the bill: ${what}`, part: "repairs" }];
    return [{ text: `${flag}Get it done and record the bill: ${what}`, part: "repairs" }];
  });
}

/** What staff should do next for one flat, most basic step first. */
export function flatTodos(f: FlatFile, now = Date.now()): Todo[] {
  const todos: Todo[] = [];
  const start = startTodo(f);
  if (start) todos.push(start);
  if (f.agreement?.status === "active" || f.listing) {
    const listing = listingTodo(f, now);
    if (listing) todos.push(listing);
  }
  todos.push(...applicantTodos(f), ...repairTodos(f, now));
  for (const r of f.repairs) if (r.bill_status === "waiting") todos.push({ text: "Waiting for the owner to approve what the tenant paid for a repair", part: "repairs", waiting: true });

  const today = new Date(now).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  if (f.tenancy?.status === "move_in_pending") return [...todos, { text: `Waiting for the owner to confirm ${f.tenancy.tenant_name ?? "the tenant"}`, part: "tenant", waiting: true }];
  if (f.refused && !f.tenancy) todos.push({ text: "The owner did not confirm the tenant. Talk to the owner", part: "tenant" });
  if (f.tenancy && f.tenancy.end_date < today) todos.push({ text: "The agreement has ended. Renew it or record the move-out", part: "tenant" });
  else if (f.tenancy && f.tenancy.end_date <= new Date(now + 30 * DAY).toISOString().slice(0, 10) && !f.renewal) todos.push({ text: "The agreement ends within a month. Renew it or plan the move-out", part: "tenant" });
  for (const r of f.rent) {
    if (r.due_date < today && Number(r.paid_paise) < Number(r.amount_paise)) todos.push({ text: `Rent for ${month(r.period_key)} is late. Call the tenant`, part: "tenant" });
  }
  if (f.tenancy && Number(f.tenancy.deposit_received_paise) < Number(f.tenancy.security_deposit_paise)) todos.push({ text: "Record the deposit once the owner has it", part: "tenant" });
  for (const t of f.past) {
    if (t.unused_rent_status === "waiting") todos.push({ text: `Owner to decide on unused rent for ${t.tenant_name ?? "the last tenant"}`, part: "tenant", waiting: true });
    else if (Number(t.deposit_to_return_paise) > 0 && !t.deposit_returned_on) todos.push({ text: `Record the deposit given back to ${t.tenant_name ?? "the last tenant"}`, part: "tenant" });
  }
  if (f.renewal?.status === "waiting") todos.push({ text: "Waiting for the owner to answer on the renewal", part: "tenant", waiting: true });
  if (f.renewal?.status === "declined") todos.push({ text: "The owner said no to the renewal. Talk to them and the tenant", part: "tenant" });
  const gap = f.agreement?.status === "active" ? VISIT_GAP_DAYS[f.agreement.visit_frequency] : undefined;
  if (gap && f.readiness_status === "ready" && older(f.visits[0]?.completed_at, gap, now)) todos.push({ text: "The regular visit is due", part: "visits" });
  return todos;
}
