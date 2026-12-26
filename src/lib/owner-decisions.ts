import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { applyRenewal } from "@/lib/rent";
import { confirmEarlierTenant } from "@/lib/tenancy-finance";
import { settleTenantBills } from "@/lib/tenant-bills";

export interface OwnerActor {
  accountId: string;
  personId: string;
  correlationId: string;
  role?: "admin";
}

/** Flats a person can open as the owner today: access still open, and ownership proved. Needs the account as $1 and the person as $2. */
export const OWNED_FLATS = `(SELECT own.property_id FROM ownerships own
  JOIN role_grants rg ON rg.scope_type = 'property' AND rg.scope_id = own.property_id AND rg.account_id = $1 AND rg.role IN ('owner', 'owner_rep')
  WHERE own.person_id = $2 AND own.verification_status = 'verified' AND (own.valid_until IS NULL OR own.valid_until > NOW())
    AND rg.revoked_at IS NULL AND rg.effective_from <= NOW() AND (rg.effective_until IS NULL OR rg.effective_until > NOW()))`;

export async function isVerifiedOwner(db: DbClient, actor: { accountId: string; personId: string }, propertyId: string): Promise<boolean> {
  const owned = await db.query(`SELECT 1 FROM properties WHERE id = $3 AND id IN ${OWNED_FLATS}`, [actor.accountId, actor.personId, propertyId]);
  return owned.rows.length > 0;
}

async function audit(db: DbClient, actor: OwnerActor, propertyId: string, entityType: string, entityId: string, action: string, metadata = {}) {
  await recordAudit(db, {
    actorAccountId: actor.accountId,
    actorRole: actor.role ?? "owner",
    scopeType: "property",
    scopeId: propertyId,
    entityType,
    entityId,
    action,
    correlationId: actor.correlationId,
    metadata,
  });
}

export async function acceptOffer(db: DbClient, actor: OwnerActor, input: { agreementId: string; fullName: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const spelled = (s: string) => s.toLowerCase().replace(/[\s.]+/g, "");
    const me = await tx.query<{ full_name: string }>(`SELECT full_name FROM persons WHERE id = $1`, [actor.personId]);
    if (me.rows[0] && spelled(me.rows[0].full_name) !== spelled(input.fullName)) throw new Error("NAME_DOES_NOT_MATCH");
    const res = await tx.query<{ property_id: string }>(
      `UPDATE management_agreements
       SET accepted_at = NOW(), accepted_by = $2, accepted_name = $3, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND owner_person_id = $4 AND status = 'pending_signature' AND accepted_at IS NULL
       RETURNING property_id`,
      [input.agreementId, actor.accountId, input.fullName.trim(), actor.personId]
    );
    if (!res.rows[0]) throw new Error("ALREADY_ANSWERED");
    await audit(tx, actor, res.rows[0].property_id, "management_agreement", input.agreementId, "offer.accepted", { acceptedName: input.fullName.trim() });
  });
}

const TARGETS = {
  quote: {
    find: `SELECT wo.property_id, NULL::int AS version FROM quotes q JOIN work_orders wo ON wo.id = q.work_order_id WHERE q.id = $1`,
    save: `UPDATE quotes SET status = CASE WHEN $2 = 'approved' THEN 'approved' ELSE 'rejected' END, owner_note = $3, decided_by = $4, decided_at = NOW()
           WHERE id = $1 AND status = 'submitted' RETURNING id`,
  },
  application: {
    find: `SELECT property_id, version FROM applications WHERE id = $1 FOR UPDATE`,
    save: `UPDATE applications SET owner_decision = $2, owner_note = $3, decided_by = $4, owner_decided_at = NOW(), version = version + 1, updated_at = NOW()
           WHERE id = $1 AND sent_to_owner_at IS NOT NULL AND owner_decision IS NULL AND status IN ('submitted', 'under_review') RETURNING id`,
  },
  listing: {
    find: `SELECT property_id, version FROM listings WHERE id = $1 FOR UPDATE`,
    save: `UPDATE listings SET owner_decision = $2, owner_note = $3, owner_decided_at = NOW(), version = version + 1, updated_at = NOW()
           WHERE id = $1 AND $4::uuid IS NOT NULL AND sent_to_owner_at IS NOT NULL AND owner_decision IS NULL AND publication_state = 'draft' RETURNING id`,
  },
  renewal: {
    find: `SELECT t.property_id, NULL::int AS version FROM tenancy_renewals r JOIN tenancies t ON t.id = r.tenancy_id WHERE r.id = $1 FOR UPDATE OF t`,
    save: `UPDATE tenancy_renewals r SET status = $2, owner_note = $3, decided_by = $4, decided_at = NOW() FROM tenancies t
           WHERE r.id = $1 AND r.status = 'waiting' AND t.id = r.tenancy_id AND t.status = 'active' RETURNING r.id`,
  },
  tenant: {
    find: `SELECT property_id, NULL::int AS version FROM tenancies WHERE id = $1 FOR UPDATE`,
    save: `UPDATE tenancies SET status = CASE WHEN $2 = 'approved' THEN 'active' ELSE 'voided' END, owner_note = $3, version = version + 1, updated_at = NOW()
           WHERE id = $1 AND $4::uuid IS NOT NULL AND status = 'move_in_pending' RETURNING id`,
  },
  tenant_bill: {
    find: `SELECT property_id, NULL::int AS version FROM tenant_bills WHERE id = $1 FOR UPDATE`,
    save: `UPDATE tenant_bills SET status = $2, owner_note = $3, decided_by = $4, decided_at = NOW() WHERE id = $1 AND status = 'waiting' RETURNING id`,
  },
  // Rent for days the tenant did not use. The id is the tenancy's.
  unused_rent: {
    find: `SELECT property_id, NULL::int AS version FROM tenancies WHERE id = $1 FOR UPDATE`,
    save: `UPDATE deposit_obligations SET unused_rent_status = $2, unused_rent_note = $3, unused_rent_decided_by = $4 WHERE tenancy_id = $1 AND unused_rent_status = 'waiting' RETURNING id`,
  },
} as const;

export type DecisionTarget = keyof typeof TARGETS;
/** The one list the owner and staff screens accept, so a new question cannot be left out of either. */
export const DECISION_TARGETS = Object.keys(TARGETS) as [DecisionTarget, ...DecisionTarget[]];

interface DecisionInput {
  target: DecisionTarget;
  id: string;
  decision: "approved" | "declined";
  note?: string;
  /** What the person was looking at. A listing or applicant that changed since is refused. */
  version?: number;
}

/** For an owner who answered by phone or WhatsApp. The note says how, and the record shows who wrote it down. */
export async function recordOwnerAnswer(db: DbClient, actor: Omit<OwnerActor, "personId">, input: DecisionInput & { note: string }): Promise<void> {
  await decide(db, { ...actor, personId: "", role: "admin" }, input);
}

export async function decideAsOwner(db: DbClient, actor: Omit<OwnerActor, "role">, input: DecisionInput): Promise<void> {
  await decide(db, actor, input);
}

/** One yes or no. The WHERE clauses make a second click or a stale page harmless. */
async function decide(db: DbClient, actor: OwnerActor, input: DecisionInput): Promise<void> {
  await db.transaction(async (tx) => {
    const found = await tx.query<{ property_id: string; version: number | null }>(TARGETS[input.target].find, [input.id]);
    if (!found.rows[0]) throw new Error("FORBIDDEN");
    const { property_id: propertyId, version } = found.rows[0];
    if (actor.role !== "admin" && !(await isVerifiedOwner(tx, actor, propertyId))) throw new Error("FORBIDDEN");
    // A question left from an earlier owner's time is not the new owner's to answer.
    if (actor.role !== "admin" && (input.target === "tenant_bill" || input.target === "unused_rent")) {
      const earlier = await tx.query(
        `SELECT 1 FROM tenancies t JOIN management_agreements a ON a.property_id = t.property_id AND a.status = 'terminated' AND a.owner_person_id <> $2
         WHERE t.id = COALESCE((SELECT tenancy_id FROM tenant_bills WHERE id = $1), $1) AND t.created_at < a.effective_until`,
        [input.id, actor.personId]
      );
      if (earlier.rows[0]) throw new Error("FORBIDDEN");
    }
    if (version !== null && version !== input.version && (actor.role !== "admin" || input.version !== undefined)) throw new Error("VERSION_CONFLICT");
    const saved = await tx.query(TARGETS[input.target].save, [input.id, input.decision, input.note?.trim() || null, actor.accountId]);
    if (!saved.rows[0]) throw new Error("ALREADY_ANSWERED");
    if (input.target === "renewal" && input.decision === "approved") await applyRenewal(tx, input.id, { actorAccountId: actor.accountId, correlationId: actor.correlationId });
    if (input.target === "tenant") await confirmEarlierTenant(tx, { tenancyId: input.id, decision: input.decision, correlationId: actor.correlationId });
    if (input.target === "tenant_bill" && input.decision === "approved") {
      // The repair is the owner's cost from the day they agree to it.
      const bill = await tx.query<{ tenancy_id: string }>(
        `INSERT INTO ledger_entries (source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, created_by)
         SELECT 'tenant_bill', id, property_id, tenancy_id, 'vendor_payable', 'debit', amount_paise, $2 FROM tenant_bills WHERE id = $1
         RETURNING tenancy_id`,
        [input.id, actor.accountId]
      );
      await settleTenantBills(tx, { tenancyId: bill.rows[0].tenancy_id, actorAccountId: actor.accountId, correlationId: actor.correlationId });
    }
    if (input.target === "unused_rent" && input.decision === "approved") {
      await tx.query(`UPDATE deposit_obligations SET refunded_paise = refunded_paise + unused_rent_paise, advance_due_back_paise = advance_due_back_paise + unused_rent_paise WHERE tenancy_id = $1`, [input.id]);
      // The owner's report must not keep rent that is being given back.
      await tx.query(
        `INSERT INTO ledger_entries (source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, created_by)
         SELECT 'rent_returned', tenancy_id, $2, tenancy_id, 'rent_collected', 'debit', unused_rent_paise, $3 FROM deposit_obligations WHERE tenancy_id = $1`,
        [input.id, propertyId, actor.accountId]
      );
    }
    await audit(tx, actor, propertyId, input.target, input.id, `${input.target}.owner_${input.decision}`, { note: input.note ?? null });
  });
}
