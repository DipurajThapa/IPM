import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { enqueueOutbox } from "@/lib/outbox";
import { describeNeeds, missingNeeds, type RenterNeeds } from "@/lib/renter-needs";

export type LeadSource =
  | "website_owner"
  | "website_tenant"
  | "website_vendor"
  | "website_contact"
  | "website_assistant"
  | "manual";

export type LeadIntent =
  | "owner_management"
  | "rent_out"
  | "tenant_enquiry"
  | "vendor_empanelment"
  | "general";

export interface SubmitEnquiryInput {
  idempotencyKey: string;
  source: LeadSource;
  intent: LeadIntent;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  locality?: string | null;
  propertySummary?: string | null;
  notes?: string | null;
  needs?: RenterNeeds;
  consentGiven: boolean;
  correlationId: string;
}

/** The last ten digits, so "+91 90000 00001" and "9000000001" count as one person. */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-10) : null;
}

/** "Ravi" and "Ravi Sharma" are one person. "Meena" on Ravi's phone is another. */
export function sameName(a: string, b: string): boolean {
  const [short, long] = [a, b].map((n) => n.toLowerCase().split(/\s+/).filter(Boolean)).sort((x, y) => x.length - y.length);
  return short.every((word) => long.includes(word));
}

const SAME_CONTACT = `(
  ($1::text IS NOT NULL AND LOWER(email) = LOWER($1))
  OR ($2::text IS NOT NULL AND RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10) = $2)
)`;

export async function submitEnquiry(
  db: DbClient,
  input: SubmitEnquiryInput
): Promise<{ leadId: string; deduplicated: boolean; potentialDuplicateOf: string | null }> {
  if (!input.consentGiven) {
    throw new Error("CONSENT_REQUIRED");
  }
  if (!input.email && !input.phone) {
    throw new Error("CONTACT_REQUIRED");
  }

  // Idempotency check (T01)
  const existingByKey = await db.query<{ id: string; duplicate_of_lead_id: string | null }>(
    `SELECT id, duplicate_of_lead_id FROM leads WHERE idempotency_key = $1 LIMIT 1`,
    [input.idempotencyKey]
  );
  if (existingByKey.rows[0]) {
    return {
      leadId: existingByKey.rows[0].id,
      deduplicated: true,
      potentialDuplicateOf: existingByKey.rows[0].duplicate_of_lead_id,
    };
  }

  const needs = input.needs ?? {};
  return db.transaction(async (tx) => {
    // Detect potential duplicate contact for supervised review (T02) - never auto-merge
    let potentialDuplicateOf: string | null = null;
    if (input.email || input.phone) {
      const dupRes = await tx.query<{ id: string }>(
        `SELECT id FROM leads
         WHERE status NOT IN ('lost', 'withdrawn')
           AND ${SAME_CONTACT}
         ORDER BY created_at ASC
         LIMIT 1`,
        [input.email?.trim() || null, phoneKey(input.phone)]
      );
      potentialDuplicateOf = dupRes.rows[0]?.id ?? null;
    }

    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO leads (
        idempotency_key, source, intent, full_name, email, phone,
        locality, property_summary, notes, consent_given, duplicate_of_lead_id, needs_json, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, $10, $11, $12)
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id`,
      [
        input.idempotencyKey,
        input.source,
        input.intent,
        input.fullName.trim(),
        input.email?.trim() || null,
        input.phone?.trim() || null,
        input.locality?.trim() || null,
        input.propertySummary?.trim() || null,
        input.notes?.trim() || null,
        potentialDuplicateOf,
        JSON.stringify(needs),
        input.needs && missingNeeds(needs).length === 0 ? "qualified" : "submitted",
      ]
    );

    // The same send arrived twice at the same moment and the other one saved it.
    if (!inserted.rows[0]) {
      const saved = await tx.query<{ id: string }>(`SELECT id FROM leads WHERE idempotency_key = $1`, [input.idempotencyKey]);
      return { leadId: saved.rows[0].id, deduplicated: true, potentialDuplicateOf };
    }

    const leadId = inserted.rows[0].id;

    await recordAudit(tx, {
      entityType: "lead",
      entityId: leadId,
      action: "lead.submitted",
      correlationId: input.correlationId,
      metadata: {
        source: input.source,
        intent: input.intent,
        potentialDuplicateOf,
      },
    });

    await queueCrmSync(tx, leadId, input.correlationId);

    return { leadId, deduplicated: false, potentialDuplicateOf };
  });
}

/** Sends the enquiry as it stands now. The CRM matches on email or phone, so sending it again updates one record. */
/** They live in one of our flats now, so nobody should ring them about finding one. */
export async function closeRenterEnquiries(tx: DbClient, personId: string, correlationId: string): Promise<void> {
  const person = await tx.query<{ full_name: string; email: string | null; phone: string | null }>(`SELECT full_name, email, phone FROM persons WHERE id = $1`, [personId]);
  const contact = [person.rows[0]?.email ?? null, phoneKey(person.rows[0]?.phone)];
  const open = await tx.query<{ id: string; full_name: string }>(
    `SELECT id, full_name FROM leads WHERE ${SAME_CONTACT} AND intent = 'tenant_enquiry' AND status NOT IN ('converted', 'lost', 'withdrawn') FOR UPDATE`,
    contact
  );
  for (const { id, full_name } of open.rows) {
    if (!sameName(full_name, person.rows[0].full_name)) continue;
    await tx.query(`UPDATE leads SET status = 'converted', converted_person_id = $2, version = version + 1, updated_at = NOW() WHERE id = $1`, [id, personId]);
    await recordAudit(tx, { entityType: "lead", entityId: id, action: "lead.moved_in", correlationId });
    await queueCrmSync(tx, id, correlationId);
  }
}

async function queueCrmSync(tx: DbClient, leadId: string, correlationId: string): Promise<void> {
  const res = await tx.query<{ full_name: string; email: string | null; phone: string | null; intent: string; source: string; locality: string | null; needs_json: RenterNeeds; version: number }>(
    `UPDATE leads SET crm_sync_status = 'pending' WHERE id = $1 RETURNING full_name, email, phone, intent, source, locality, needs_json, version`,
    [leadId]
  );
  const lead = res.rows[0];
  await enqueueOutbox(tx, {
    eventType: "lead.created",
    entityType: "lead",
    entityId: leadId,
    correlationId,
    idempotencyKey: `lead.created:${leadId}:v${lead.version}`,
    payload: {
      localLeadId: leadId,
      fullName: lead.full_name,
      email: lead.email,
      phone: lead.phone,
      intent: lead.intent,
      source: lead.source,
      locality: lead.locality,
      needs: describeNeeds(lead.needs_json) || null,
    },
  });
}

const NOTES_MAX = 4000;

/** What this message adds to an enquiry we already hold, in words staff can check. */
function newNotes(
  held: { needs_json: RenterNeeds; notes: string | null; email: string | null; phone: string | null },
  input: Pick<SubmitEnquiryInput, "notes" | "email" | "phone" | "needs">
): string {
  const old: Record<string, unknown> = held.needs_json;
  const changed = Object.fromEntries(Object.entries(input.needs ?? {}).filter(([k, v]) => old[k] !== undefined && v !== undefined && JSON.stringify(old[k]) !== JSON.stringify(v))) as RenterNeeds;
  const email = input.email?.trim();
  const phone = input.phone?.trim();
  return [
    input.notes?.trim(),
    describeNeeds(changed) && `Later asked for: ${describeNeeds(changed)}.`,
    email && email.toLowerCase() !== held.email?.toLowerCase() && `Also gave the email ${email}. Check it with them first.`,
    phone && phoneKey(phone) !== phoneKey(held.phone) && `Also gave the phone ${phone}. Check it with them first.`,
  ].filter((line): line is string => Boolean(line) && !held.notes?.includes(line as string)).join("\n");
}

/**
 * Someone who books, asks the assistant or comes back is one person to call, not three.
 * Adds to their open enquiry when there is one, otherwise starts a new one.
 * Nobody has proved the phone or email is theirs, so nothing already recorded is replaced:
 * a new contact or a changed wish goes in the notes for staff to check.
 */
export async function recordInterest(
  db: DbClient,
  input: Omit<SubmitEnquiryInput, "intent"> & { intent?: LeadIntent }
): Promise<{ leadId: string; joined: boolean }> {
  if (!input.consentGiven) throw new Error("CONSENT_REQUIRED");
  if (!input.email && !input.phone) throw new Error("CONTACT_REQUIRED");
  const intent = input.intent ?? "tenant_enquiry";
  const contact = [input.email?.trim() || null, phoneKey(input.phone)];
  return db.transaction(async (tx) => {
    // Two requests from one person at the same moment wait for each other, so only one enquiry is made.
    await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [contact[1] ?? contact[0]!.toLowerCase()]);
    const open = await tx.query<{ id: string; full_name: string; needs_json: RenterNeeds; notes: string | null; email: string | null; phone: string | null }>(
      `SELECT id, full_name, needs_json, notes, email, phone FROM leads
       WHERE ${SAME_CONTACT} AND intent = $3 AND status NOT IN ('converted', 'lost', 'withdrawn')
       ORDER BY created_at DESC FOR UPDATE`,
      [...contact, intent]
    );
    const found = open.rows.find((lead) => sameName(lead.full_name, input.fullName));
    const added = found ? newNotes(found, input) : "";
    if (!found || (found.notes?.length ?? 0) + added.length > NOTES_MAX) {
      const made = await submitEnquiry(tx, { ...input, intent });
      return { leadId: made.leadId, joined: false };
    }
    const needs = { ...input.needs, ...found.needs_json };
    await tx.query(
      `UPDATE leads SET
         notes = CONCAT_WS(E'\\n', notes, NULLIF($2::text, '')), needs_json = $3,
         status = CASE WHEN status IN ('submitted', 'validated') AND $4::boolean THEN 'qualified' ELSE status END,
         version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [found.id, added, JSON.stringify(needs), missingNeeds(needs).length === 0]
    );
    await recordAudit(tx, {
      entityType: "lead",
      entityId: found.id,
      action: "lead.asked_again",
      correlationId: input.correlationId,
      metadata: { source: input.source },
    });
    await queueCrmSync(tx, found.id, input.correlationId);
    return { leadId: found.id, joined: true };
  });
}

export async function qualifyLead(
  db: DbClient,
  input: {
    leadId: string;
    nextStatus: "validated" | "qualified" | "contact_scheduled" | "lost" | "withdrawn";
    expectedVersion: number;
    actorAccountId: string;
    notes?: string;
    correlationId: string;
  }
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `UPDATE leads
       SET status = $2,
           notes = COALESCE($3, notes),
           assigned_to = COALESCE(assigned_to, $4),
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1 AND version = $5 AND converted_person_id IS NULL AND status <> 'withdrawn'
       RETURNING id`,
      [input.leadId, input.nextStatus, input.notes ?? null, input.actorAccountId, input.expectedVersion]
    );
    if (!res.rows[0]) {
      throw new Error("VERSION_CONFLICT");
    }

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      entityType: "lead",
      entityId: input.leadId,
      action: `lead.${input.nextStatus}`,
      correlationId: input.correlationId,
    });
  });
}

export async function mergeDuplicateLead(
  db: DbClient,
  input: {
    duplicateLeadId: string;
    canonicalLeadId: string;
    actorAccountId: string;
    reason: string;
    correlationId: string;
  }
): Promise<void> {
  if (input.duplicateLeadId === input.canonicalLeadId) {
    throw new Error("INVALID_MERGE_TARGET");
  }
  await db.transaction(async (tx) => {
    const target = await tx.query(`SELECT 1 FROM leads WHERE id = $1 AND status <> 'withdrawn'`, [input.canonicalLeadId]);
    if (!target.rows[0]) throw new Error("INVALID_MERGE_TARGET");
    const upd = await tx.query<{ id: string }>(
      `UPDATE leads
       SET duplicate_of_lead_id = $2::uuid,
           status = 'withdrawn',
           notes = COALESCE(notes, '') || ' [Merged into ' || $2::text || ': ' || $3::text || ']',
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [input.duplicateLeadId, input.canonicalLeadId, input.reason]
    );
    if (!upd.rows[0]) throw new Error("LEAD_NOT_FOUND");

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      entityType: "lead",
      entityId: input.duplicateLeadId,
      action: "lead.merged",
      correlationId: input.correlationId,
      metadata: { canonicalLeadId: input.canonicalLeadId, reason: input.reason },
    });
  });
}

export async function convertLeadToPerson(
  db: DbClient,
  input: {
    leadId: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ personId: string }> {
  return db.transaction(async (tx) => {
    const leadRes = await tx.query<{
      id: string;
      full_name: string;
      email: string | null;
      phone: string | null;
      converted_person_id: string | null;
    }>(`SELECT id, full_name, email, phone, converted_person_id FROM leads WHERE id = $1 LIMIT 1`, [
      input.leadId,
    ]);
    const lead = leadRes.rows[0];
    if (!lead) throw new Error("LEAD_NOT_FOUND");

    if (lead.converted_person_id) {
      return { personId: lead.converted_person_id };
    }

    let personId: string | null = null;
    if (lead.email) {
      const pRes = await tx.query<{ id: string }>(
        `SELECT id FROM persons WHERE LOWER(email) = LOWER($1) AND status = 'active' LIMIT 1`,
        [lead.email]
      );
      personId = pRes.rows[0]?.id ?? null;
    } else if (lead.phone) {
      // With no email, the same name on the same number is the same person.
      const pRes = await tx.query<{ id: string }>(
        `SELECT id FROM persons WHERE phone = $1 AND LOWER(full_name) = LOWER($2) AND status = 'active' LIMIT 1`,
        [lead.phone, lead.full_name]
      );
      personId = pRes.rows[0]?.id ?? null;
    }

    if (!personId) {
      const ins = await tx.query<{ id: string }>(
        `INSERT INTO persons (full_name, email, phone) VALUES ($1, $2, $3) RETURNING id`,
        [lead.full_name, lead.email, lead.phone]
      );
      personId = ins.rows[0].id;
    }

    await tx.query(
      `UPDATE leads
       SET status = 'converted', converted_person_id = $2, version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [lead.id, personId]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      entityType: "lead",
      entityId: lead.id,
      action: "lead.converted",
      correlationId: input.correlationId,
      metadata: { personId },
    });

    return { personId };
  });
}
