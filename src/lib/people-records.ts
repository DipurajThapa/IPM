import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { phoneKey, sameName } from "@/lib/leads";
import type { StaffActor } from "@/lib/owner-onboarding";
import { createVaultAdapterFromEnv, type StorageAdapter } from "@/lib/vault";

export interface ContactRecord {
  kind: "enquiry" | "person"; id: string; full_name: string; email: string | null; phone: string | null;
  what: string; status: string; needs_json: { bhk?: number; maxRentInr?: number } | null; created_at: string; offers: boolean;
}

const RECORDS = `
  SELECT 'enquiry' AS kind, l.id, l.full_name, l.email, l.phone, l.intent AS what, l.status, l.needs_json, l.created_at,
         COALESCE((SELECT c.action = 'given' FROM consent_records c WHERE c.contact_key = COALESCE(LOWER(l.email), RIGHT(REGEXP_REPLACE(l.phone, '\\D', '', 'g'), 10)) AND c.purpose = 'matching_flats' ORDER BY c.seq DESC LIMIT 1), FALSE) AS offers
  FROM leads l
  UNION ALL
  SELECT 'person', p.id, p.full_name, p.email, p.phone,
         COALESCE((SELECT STRING_AGG(DISTINCT rg.role, ', ') FROM accounts a JOIN role_grants rg ON rg.account_id = a.id AND rg.revoked_at IS NULL WHERE a.person_id = p.id), 'no login'),
         p.status, NULL::jsonb, p.created_at, FALSE
  FROM persons p`;

/** Everything held about anyone whose name, email or phone matches. */
export async function searchContacts(db: DbClient, query: string): Promise<ContactRecord[]> {
  const words = query.trim();
  if (words.length < 2) return [];
  const digits = words.replace(/\D/g, "");
  const res = await db.query<ContactRecord>(
    `SELECT * FROM (${RECORDS}) r
     WHERE r.full_name ILIKE $1 OR r.email ILIKE $1 OR ($2::text IS NOT NULL AND REGEXP_REPLACE(r.phone, '\\D', '', 'g') LIKE $2)
     ORDER BY r.created_at DESC LIMIT 100`,
    [`%${words.replace(/[%_\\]/g, "\\$&")}%`, digits.length >= 4 ? `%${digits}%` : null]
  );
  return res.rows;
}

export interface Correction {
  kind: "enquiry" | "person"; recordId: string; fullName: string; email?: string; phone?: string; bhk?: number; maxRentInr?: number;
}

/** Fixes what was typed wrongly, or what the person has told staff since. The sign-in email of a login does not change. */
export async function correctContact(db: DbClient, actor: StaffActor, input: Correction): Promise<void> {
  const values = [input.recordId, input.fullName, input.email || null, input.phone || null];
  const needs = JSON.stringify(Object.fromEntries(Object.entries({ bhk: input.bhk, maxRentInr: input.maxRentInr }).filter(([, v]) => v)));
  const res = input.kind === "enquiry"
    ? await db.query(`UPDATE leads SET full_name = $2, email = $3, phone = $4, needs_json = needs_json || $5::jsonb, version = version + 1, updated_at = NOW() WHERE id = $1 RETURNING id`, [...values, needs])
    : await db.query(`UPDATE persons SET full_name = $2, email = $3, phone = $4, version = version + 1, updated_at = NOW() WHERE id = $1 RETURNING id`, values);
  if (!res.rows[0]) throw new Error("NOT_OPEN");
  await recordAudit(db, { actorAccountId: actor.accountId, actorRole: "admin", entityType: input.kind, entityId: input.recordId, action: `${input.kind}.corrected`, correlationId: actor.correlationId });
}

/** Someone who still owns, rents, applies or signs in cannot be erased: the records about money and keys depend on their name. */
const STILL_HERE = `
  SELECT 1 FROM persons p WHERE p.id = ANY($1::uuid[]) AND (
    EXISTS (SELECT 1 FROM ownerships o WHERE o.person_id = p.id AND o.verification_status <> 'rejected')
    OR EXISTS (SELECT 1 FROM tenancy_parties tp JOIN tenancies t ON t.id = tp.tenancy_id WHERE tp.person_id = p.id AND t.status NOT IN ('ended', 'voided'))
    OR EXISTS (SELECT 1 FROM applications a WHERE a.applicant_person_id = p.id AND a.status IN ('submitted', 'under_review', 'verification_pending', 'accepted'))
    OR EXISTS (SELECT 1 FROM accounts a JOIN role_grants rg ON rg.account_id = a.id AND rg.revoked_at IS NULL WHERE a.person_id = p.id))`;

/**
 * Removes the name, phone, email and notes from every record of one person. Money and visit records stay, without the name.
 * "One person" means the same phone or email and the same name, so a partner on a shared phone is left alone.
 */
export async function eraseContact(db: DbClient, actor: StaffActor, input: { kind: "enquiry" | "person"; recordId: string }): Promise<{ erased: number }> {
  return db.transaction(async (tx) => {
    const table = input.kind === "enquiry" ? "leads" : "persons";
    const one = (await tx.query<{ full_name: string; email: string | null; phone: string | null }>(`SELECT full_name, email, phone FROM ${table} WHERE id = $1`, [input.recordId])).rows[0];
    if (!one) throw new Error("NOT_OPEN");
    const email = one.email?.toLowerCase() ?? null;
    const phone = phoneKey(one.phone);
    const same = `(($1::text IS NOT NULL AND LOWER(email) = $1) OR ($2::text IS NOT NULL AND RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $2))`;
    const ids = async (from: string) => {
      const rows = (await tx.query<{ id: string; full_name: string }>(`SELECT id, full_name FROM ${from} WHERE ${same}`, [email, phone])).rows;
      return [...new Set([...rows.filter((r) => sameName(r.full_name, one.full_name)).map((r) => r.id), ...(from === table ? [input.recordId] : [])])];
    };
    const leads = await ids("leads");
    const persons = await ids("persons");
    if ((await tx.query(STILL_HERE, [persons])).rows.length) throw new Error("PERSON_STILL_ACTIVE");

    await tx.query(`UPDATE leads SET full_name = 'Removed', email = NULL, phone = NULL, notes = NULL, property_summary = NULL, locality = NULL, needs_json = '{}'::jsonb, status = 'withdrawn', version = version + 1, updated_at = NOW() WHERE id = ANY($1::uuid[])`, [leads]);
    await tx.query(`UPDATE persons SET full_name = 'Removed', email = NULL, phone = NULL, status = 'archived', version = version + 1, updated_at = NOW() WHERE id = ANY($1::uuid[])`, [persons]);
    await tx.query(`UPDATE accounts SET email = 'removed-' || id || '@invalid', status = 'revoked' WHERE person_id = ANY($1::uuid[])`, [persons]);
    await tx.query(`UPDATE communications SET body_preview = 'Removed' WHERE lead_id = ANY($1::uuid[]) OR person_id = ANY($2::uuid[])`, [leads, persons]);
    await tx.query(`UPDATE notification_deliveries SET status = 'suppressed' WHERE status = 'queued' AND communication_id IN (SELECT id FROM communications WHERE lead_id = ANY($1::uuid[]) OR person_id = ANY($2::uuid[]))`, [leads, persons]);
    // Copies waiting to go to the CRM or a sender hold the name and phone, so they are emptied and closed.
    await tx.query(`UPDATE outbox_events SET payload_json = '{}'::jsonb, status = 'succeeded', processed_at = COALESCE(processed_at, NOW())
      WHERE entity_id = ANY($1::uuid[]) OR entity_id IN (SELECT id FROM communications WHERE lead_id = ANY($1::uuid[]) OR person_id = ANY($2::uuid[]))`, [leads, persons]);
    // A message's duplicate-check key can spell out the email or phone it was written for.
    await tx.query(`UPDATE outbox_events SET idempotency_key = 'erased:' || id WHERE entity_id IN (SELECT id FROM communications WHERE lead_id = ANY($1::uuid[]) OR person_id = ANY($2::uuid[]))`, [leads, persons]);
    await tx.query(`UPDATE communications SET idempotency_key = 'erased:' || id WHERE lead_id = ANY($1::uuid[]) OR person_id = ANY($2::uuid[])`, [leads, persons]);
    await tx.query(`UPDATE applications SET contact_note = NULL, owner_summary = NULL WHERE applicant_person_id = ANY($1::uuid[])`, [persons]);
    await tx.query(`UPDATE documents SET deleted_at = NOW(), original_filename = 'erase-pending' WHERE owner_entity_type = 'application' AND owner_entity_id IN (SELECT id FROM applications WHERE applicant_person_id = ANY($1::uuid[]))`, [persons]);
    // Photos and receipts on their tenancy and repairs, and anything they added elsewhere, go too.
    const theirTenancies = `SELECT tenancy_id FROM tenancy_parties WHERE person_id = ANY($1::uuid[]) AND party_role = 'primary_tenant'`;
    await tx.query(`UPDATE documents SET deleted_at = COALESCE(deleted_at, NOW()), original_filename = 'erase-pending' WHERE owner_entity_type IN ('tenancy', 'request', 'statement')
      AND (uploaded_by IN (SELECT id FROM accounts WHERE person_id = ANY($1::uuid[])) OR owner_entity_id IN (${theirTenancies})
        OR owner_entity_id IN (SELECT id FROM service_requests WHERE tenancy_id IN (${theirTenancies})))`, [persons]);
    await tx.query(`UPDATE consent_records SET contact_key = 'erased', action = 'withdrawn', stop_token = NULL WHERE lead_id = ANY($1::uuid[])`, [leads]);
    // Each kind of call task points at its own record: the enquiry, a visit, an application or a tenancy.
    // Ones pointing elsewhere are matched by contact and name, the same way the records above are.
    const byContact = (await tx.query<{ id: string; full_name: string }>(`SELECT id, full_name FROM follow_ups WHERE ${same}`, [email, phone])).rows.filter((r) => sameName(r.full_name, one.full_name)).map((r) => r.id);
    await tx.query(
      `DELETE FROM follow_ups WHERE id = ANY($3::uuid[]) OR ref_id = ANY($1::uuid[])
         OR ref_id IN (SELECT id FROM appointments WHERE lead_id = ANY($1::uuid[]))
         OR ref_id IN (SELECT id FROM applications WHERE applicant_person_id = ANY($2::uuid[]))
         OR ref_id IN (SELECT tenancy_id FROM tenancy_parties WHERE person_id = ANY($2::uuid[]) AND party_role = 'primary_tenant')`,
      [leads, persons, byContact]
    );
    for (const id of [...leads, ...persons]) {
      await recordAudit(tx, { actorAccountId: actor.accountId, actorRole: "admin", entityType: "contact", entityId: id, action: "contact.erased", correlationId: actor.correlationId });
    }
    return { erased: leads.length + persons.length };
  });
}

/** Removes the stored files of erased papers. One that cannot be removed stays marked and is tried on the next round. */
export async function purgeErasedFiles(db: DbClient, vault?: StorageAdapter): Promise<void> {
  const due = (await db.query<{ id: string; storage_key: string }>(
    // Whoever uploads picks the file name, so the name alone is never enough: only erasing hides an application paper.
    `SELECT id, storage_key FROM documents WHERE original_filename = 'erase-pending' AND owner_entity_type IN ('application', 'tenancy', 'request', 'statement') AND deleted_at IS NOT NULL LIMIT 50`)).rows;
  if (due.length === 0) return;
  const store = vault ?? createVaultAdapterFromEnv();
  for (const doc of due) {
    try {
      await store.delete(doc.storage_key);
      await db.query(`UPDATE documents SET original_filename = 'erased' WHERE id = $1`, [doc.id]);
    } catch {
      console.error(JSON.stringify({ level: "error", service: "erasure", message: "A stored file could not be removed.", documentId: doc.id }));
    }
  }
}
