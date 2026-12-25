import type { DbClient } from "@/db/client";
import { ApiError } from "@/lib/api-helpers";
import { recordAudit } from "@/lib/audit";
import { phoneKey } from "@/lib/leads";
import type { StaffActor } from "@/lib/owner-onboarding";

export interface PersonDetails {
  fullName: string; email: string; phone?: string;
  /** Staff's choice when the email is already saved with another name or phone. */
  savedDetails?: "keep" | "replace";
}
interface Saved { id: string; full_name: string; phone: string | null }

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function findPerson(tx: DbClient, email: string): Promise<Saved | null> {
  const res = await tx.query<Saved>(
    `SELECT p.id, p.full_name, p.phone FROM persons p LEFT JOIN accounts a ON a.person_id = p.id AND a.status = 'active'
     WHERE p.status = 'active' AND (LOWER(p.email) = LOWER($1) OR LOWER(a.email) = LOWER($1)) ORDER BY (a.id IS NULL), p.created_at LIMIT 1`,
    [email]
  );
  return res.rows[0] ?? null;
}

export const detailsDiffer = (saved: Saved, typed: { fullName: string; phone?: string }) =>
  !sameName(saved.full_name, typed.fullName) || Boolean(typed.phone && saved.phone && phoneKey(typed.phone) !== phoneKey(saved.phone));

/** One person per email. Staff are told when the saved name or phone is different, and choose which to keep. */
export async function savePerson(tx: DbClient, actor: StaffActor, input: PersonDetails): Promise<string> {
  const saved = await findPerson(tx, input.email);
  if (!saved) {
    const made = await tx.query<{ id: string }>(`INSERT INTO persons (full_name, email, phone) VALUES ($1, $2, $3) RETURNING id`, [input.fullName, input.email, input.phone || null]);
    return made.rows[0].id;
  }
  const differs = detailsDiffer(saved, input);
  if (differs && !input.savedDetails) {
    throw new ApiError(409, "PERSON_DETAILS_DIFFER", `This email is already saved for ${saved.full_name}${saved.phone ? `, ${saved.phone}` : ""}. Choose which details to keep, then send again.`);
  }
  if ((differs && input.savedDetails === "replace") || (!saved.phone && input.phone)) {
    await tx.query(`UPDATE persons SET full_name = $2, phone = COALESCE($3, phone), updated_at = NOW() WHERE id = $1`,
      [saved.id, input.savedDetails === "replace" ? input.fullName : saved.full_name, input.phone || null]);
    await recordAudit(tx, { actorAccountId: actor.accountId, actorRole: "admin", entityType: "person", entityId: saved.id, action: "person.details_updated", correlationId: actor.correlationId });
  }
  return saved.id;
}
