import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import type { StaffActor } from "@/lib/owner-onboarding";

export interface FollowUp { id: string; reason: string; full_name: string; phone: string | null; email: string | null; due_on: string }

/** Who deserves a call, and the records that show why. */
const REASONS = [
  `SELECT 'missed_visit', a.id, l.full_name, l.phone, l.email FROM appointments a JOIN leads l ON l.id = a.lead_id
   WHERE a.status = 'missed' AND l.status NOT IN ('withdrawn', 'lost')`,
  `SELECT 'not_chosen', a.id, p.full_name, p.phone, p.email FROM applications a JOIN persons p ON p.id = a.applicant_person_id
   WHERE a.status IN ('rejected', 'expired') AND p.status = 'active'`,
  `SELECT 'moved_out', t.id, p.full_name, p.phone, p.email FROM tenancies t
   JOIN tenancy_parties tp ON tp.tenancy_id = t.id AND tp.party_role = 'primary_tenant' JOIN persons p ON p.id = tp.person_id
   WHERE t.status = 'ended' AND p.status = 'active'`,
  `SELECT 'quiet_enquiry', l.id, l.full_name, l.phone, l.email FROM leads l
   WHERE l.intent = 'tenant_enquiry' AND l.status IN ('submitted', 'validated', 'qualified') AND l.updated_at < NOW() - INTERVAL '7 days'`,
];

export async function queueFollowUps(db: DbClient): Promise<void> {
  for (const who of REASONS) {
    await db.query(`INSERT INTO follow_ups (reason, ref_id, full_name, phone, email) ${who} ON CONFLICT (reason, ref_id) DO NOTHING`);
  }
}

export async function dueFollowUps(db: DbClient): Promise<FollowUp[]> {
  const res = await db.query<FollowUp>(
    `SELECT id, reason, full_name, phone, email, due_on::text FROM follow_ups
     WHERE done_at IS NULL AND due_on <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY due_on, created_at LIMIT 100`
  );
  return res.rows;
}

/** No answer brings it back in two days. Anything else closes it. */
export async function closeFollowUp(db: DbClient, actor: StaffActor, input: { followUpId: string; outcome: "spoke" | "no_answer" | "not_interested" }): Promise<void> {
  const res = await db.query(
    `UPDATE follow_ups SET outcome = $2,
       done_at = CASE WHEN $2 = 'no_answer' THEN NULL ELSE NOW() END,
       due_on = CASE WHEN $2 = 'no_answer' THEN (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 2 ELSE due_on END
     WHERE id = $1 AND done_at IS NULL RETURNING id`,
    [input.followUpId, input.outcome]
  );
  if (!res.rows[0]) throw new Error("NOT_OPEN");
  await recordAudit(db, { actorAccountId: actor.accountId, actorRole: "admin", entityType: "follow_up", entityId: input.followUpId, action: `follow_up.${input.outcome}`, correlationId: actor.correlationId });
}
