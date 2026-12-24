import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { enqueueOutbox } from "@/lib/outbox";

export type LeadSource =
  | "website_owner"
  | "website_tenant"
  | "website_vendor"
  | "website_contact"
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
  consentGiven: boolean;
  correlationId: string;
}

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

  return db.transaction(async (tx) => {
    // Detect potential duplicate contact for supervised review (T02) - never auto-merge
    let potentialDuplicateOf: string | null = null;
    if (input.email || input.phone) {
      const dupRes = await tx.query<{ id: string }>(
        `SELECT id FROM leads
         WHERE status NOT IN ('lost', 'withdrawn')
           AND (
             ($1::text IS NOT NULL AND LOWER(email) = LOWER($1))
             OR ($2::text IS NOT NULL AND phone = $2)
           )
         ORDER BY created_at ASC
         LIMIT 1`,
        [input.email ?? null, input.phone ?? null]
      );
      potentialDuplicateOf = dupRes.rows[0]?.id ?? null;
    }

    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO leads (
        idempotency_key, source, intent, full_name, email, phone,
        locality, property_summary, notes, consent_given, duplicate_of_lead_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, $10)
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
      ]
    );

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

    await enqueueOutbox(tx, {
      eventType: "lead.created",
      entityType: "lead",
      entityId: leadId,
      correlationId: input.correlationId,
      idempotencyKey: `lead.created:${leadId}:v1`,
      payload: {
        localLeadId: leadId,
        fullName: input.fullName.trim(),
        email: input.email?.trim() || null,
        phone: input.phone?.trim() || null,
        intent: input.intent,
        source: input.source,
        locality: input.locality?.trim() || null,
      },
    });

    return { leadId, deduplicated: false, potentialDuplicateOf };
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
       WHERE id = $1 AND version = $5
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
