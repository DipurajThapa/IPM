import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { closeRenterEnquiries } from "@/lib/leads";

interface Letting {
  propertyId: string;
  applicationId?: string | null;
  primaryTenantPersonId: string;
  startDate: string;
  monthlyRentPaise: number;
  securityDepositPaise: number;
}

/** A new tenant must be the applicant the owner approved, at the rent and deposit the owner approved. */
async function requireApprovedTenant(tx: DbClient, input: Letting): Promise<void> {
  const res = await tx.query<{ applicant_person_id: string; status: string; owner_decision: string | null; rent: string; deposit: string }>(
    `SELECT a.applicant_person_id, a.status, a.owner_decision, a.proposed_rent_paise::text AS rent, l.security_deposit_paise::text AS deposit
     FROM applications a JOIN listings l ON l.id = a.listing_id WHERE a.id = $1 AND a.property_id = $2 FOR UPDATE OF a`,
    [input.applicationId, input.propertyId]
  );
  const app = res.rows[0];
  if (!app || app.status !== "accepted" || app.applicant_person_id !== input.primaryTenantPersonId) throw new Error("APPLICATION_NOT_ELIGIBLE");
  if (app.owner_decision !== "approved") throw new Error("OWNER_APPROVAL_REQUIRED");
  if (Number(app.rent) !== input.monthlyRentPaise || Number(app.deposit) !== input.securityDepositPaise) throw new Error("RENT_NOT_APPROVED");
}

/** Without an application, only someone who lived here before Ibhan started managing the flat. */
async function requireEarlierTenant(tx: DbClient, input: Letting): Promise<void> {
  const res = await tx.query<{ earlier: boolean; held: boolean }>(
    `SELECT $2::date < (ma.effective_from AT TIME ZONE 'Asia/Kolkata')::date AS earlier,
            EXISTS (SELECT 1 FROM applications a WHERE a.property_id = ma.property_id AND a.status = 'accepted') AS held
     FROM management_agreements ma WHERE ma.property_id = $1 AND ma.status = 'active'`,
    [input.propertyId, input.startDate]
  );
  const agreement = res.rows[0];
  if (!agreement) throw new Error("NOT_MANAGED_YET");
  if (agreement.held) throw new Error("RESERVATION_CONFLICT");
  if (!agreement.earlier) throw new Error("NEW_TENANT_NEEDS_OWNER");
}

async function requireLettingAllowed(tx: DbClient, input: Letting): Promise<void> {
  // Two people moving a tenant into one flat wait for each other here.
  await tx.query(`SELECT id FROM properties WHERE id = $1 FOR UPDATE`, [input.propertyId]);
  const running = await tx.query(`SELECT 1 FROM tenancies WHERE property_id = $1 AND status IN ('signed', 'move_in_pending', 'active', 'notice') LIMIT 1`, [input.propertyId]);
  if (running.rows[0]) throw new Error("OVERLAPPING_TENANCY_CONFLICT");
  await (input.applicationId ? requireApprovedTenant(tx, input) : requireEarlierTenant(tx, input));
}

/** The flat is let: finish the application, close the others, the listing and the tenant's enquiry, and open their page if they have a login. */
async function closeLetting(tx: DbClient, tenancyId: string, input: Letting & { correlationId: string }): Promise<void> {
  await tx.query(
    `UPDATE applications SET status = CASE WHEN id = $2::uuid THEN 'moved_in' ELSE 'expired' END, reservation_expires_at = NULL,
       decision_reason = CASE WHEN id = $2::uuid THEN decision_reason ELSE 'The flat was let' END, version = version + 1, updated_at = NOW()
     WHERE property_id = $1 AND status IN ('submitted', 'under_review', 'verification_pending', 'accepted')`,
    [input.propertyId, input.applicationId ?? null]
  );
  await tx.query(
    `UPDATE listings SET publication_state = 'let', reserved_until = NULL, version = version + 1, updated_at = NOW()
     WHERE property_id = $1 AND publication_state IN ('published', 'reserved', 'paused')`,
    [input.propertyId]
  );
  await tx.query(
    `INSERT INTO role_grants (account_id, role, scope_type, scope_id)
     SELECT id, 'tenant', 'tenancy', $2::uuid FROM accounts WHERE person_id = $1 AND status = 'active'`,
    [input.primaryTenantPersonId, tenancyId]
  );
  await closeRenterEnquiries(tx, input.primaryTenantPersonId, input.correlationId);
}

export async function activateTenancy(
  db: DbClient,
  input: {
    propertyId: string;
    applicationId?: string | null;
    primaryTenantPersonId: string;
    agreementDocumentId: string;
    moveInInspectionId: string;
    startDate: string;
    endDate: string;
    monthlyRentPaise: number;
    securityDepositPaise: number;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ tenancyId: string }> {
  if (!input.agreementDocumentId) throw new Error("SIGNED_AGREEMENT_REQUIRED");
  if (!input.moveInInspectionId) throw new Error("MOVE_IN_INSPECTION_REQUIRED");

  return db.transaction(async (tx) => {
    await requireLettingAllowed(tx, input);
    const res = await tx.query<{ id: string }>(
      `INSERT INTO tenancies (
        property_id, application_id, agreement_document_id, start_date, end_date,
        monthly_rent_paise, security_deposit_paise, status, move_in_inspection_id
      ) VALUES ($1, $2, $3, $4::date, $5::date, $6, $7, 'active', $8)
      RETURNING id`,
      [
        input.propertyId,
        input.applicationId ?? null,
        input.agreementDocumentId,
        input.startDate,
        input.endDate,
        input.monthlyRentPaise,
        input.securityDepositPaise,
        input.moveInInspectionId,
      ]
    );
    const tenancyId = res.rows[0].id;
    await tx.query(`INSERT INTO tenancy_parties (tenancy_id, person_id, party_role) VALUES ($1, $2, 'primary_tenant')`, [tenancyId, input.primaryTenantPersonId]);
    await tx.query(`INSERT INTO deposit_obligations (tenancy_id, expected_paise, status) VALUES ($1, $2, 'pending')`, [tenancyId, input.securityDepositPaise]);
    await tx.query(`UPDATE properties SET occupancy_status = 'occupied', version = version + 1, updated_at = NOW() WHERE id = $1`, [input.propertyId]);
    await closeLetting(tx, tenancyId, input);

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "tenancy",
      entityId: tenancyId,
      action: "tenancy.activated",
      correlationId: input.correlationId,
      metadata: { foundByIbhan: Boolean(input.applicationId) },
    });
    return { tenancyId };
  });
}

export async function generateRentCharge(
  db: DbClient,
  input: {
    tenancyId: string;
    propertyId: string;
    periodKey: string;
    dueDate: string;
    amountPaise: number;
    category?: "rent" | "maintenance_recovery" | "utility" | "late_fee" | "other";
    actorAccountId: string | null;
    correlationId: string;
  }
): Promise<{ chargeId: string; created: boolean }> {
  return db.transaction(async (tx) => {
    const category = input.category ?? "rent";
    const existing = await tx.query<{ id: string }>(
      `SELECT id FROM charges WHERE tenancy_id = $1 AND period_key = $2 AND category = $3 LIMIT 1`,
      [input.tenancyId, input.periodKey, category]
    );
    if (existing.rows[0]) {
      return { chargeId: existing.rows[0].id, created: false };
    }

    const res = await tx.query<{ id: string }>(
      `INSERT INTO charges (tenancy_id, property_id, category, period_key, due_date, amount_paise)
       VALUES ($1, $2, $3, $4, $5::date, $6) RETURNING id`,
      [input.tenancyId, input.propertyId, category, input.periodKey, input.dueDate, input.amountPaise]
    );

    await tx.query(
      `INSERT INTO ledger_entries (source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, created_by)
       VALUES ('charge', $1, $2, $3, 'receivable_rent', 'debit', $4, $5)`,
      [res.rows[0].id, input.propertyId, input.tenancyId, input.amountPaise, input.actorAccountId]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "tenancy",
      scopeId: input.tenancyId,
      entityType: "charge",
      entityId: res.rows[0].id,
      action: "charge.created",
      correlationId: input.correlationId,
      metadata: { periodKey: input.periodKey, amountPaise: input.amountPaise },
    });

    return { chargeId: res.rows[0].id, created: true };
  });
}

export async function recordAndReconcilePayment(
  db: DbClient,
  input: {
    tenancyId: string;
    propertyId: string;
    chargeId: string;
    provider?: string;
    providerTxnRef: string;
    amountPaise: number;
    /** The day the money reached the owner. Today when left out. */
    receivedOn?: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ paymentId: string; duplicate: boolean; chargeStatus: string }> {
  const provider = input.provider ?? "manual_bank_transfer";

  return db.transaction(async (tx) => {
    const existing = await tx.query<{ id: string }>(
      `SELECT id FROM payments WHERE provider = $1 AND provider_txn_ref = $2 LIMIT 1`,
      [provider, input.providerTxnRef]
    );
    if (existing.rows[0]) {
      const ch = await tx.query<{ status: string }>(`SELECT status FROM charges WHERE id = $1`, [
        input.chargeId,
      ]);
      return {
        paymentId: existing.rows[0].id,
        duplicate: true,
        chargeStatus: ch.rows[0]?.status ?? "unknown",
      };
    }

    await requireAmountDue(tx, input);
    const payRes = await tx.query<{ id: string }>(
      `INSERT INTO payments (
        tenancy_id, provider, provider_txn_ref, amount_paise,
        reconciliation_status, reconciled_by, reconciled_at, received_at
      ) VALUES ($1, $2, $3, $4, 'reconciled', $5, NOW(), COALESCE($6::date::timestamptz, NOW())) RETURNING id`,
      [input.tenancyId, provider, input.providerTxnRef, input.amountPaise, input.actorAccountId, input.receivedOn ?? null]
    );
    const paymentId = payRes.rows[0].id;

    await tx.query(
      `INSERT INTO payment_allocations (payment_id, charge_id, allocated_paise)
       VALUES ($1, $2, $3)`,
      [paymentId, input.chargeId, input.amountPaise]
    );

    const chargeStatus = await recalculateChargeStatus(tx, input.chargeId);

    await tx.query(
      `INSERT INTO ledger_entries (source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, created_by, effective_date)
       VALUES ('payment', $1, $2, $3, 'rent_collected', 'credit', $4, $5, COALESCE($6::date, CURRENT_DATE))`,
      [paymentId, input.propertyId, input.tenancyId, input.amountPaise, input.actorAccountId, input.receivedOn ?? null]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "tenancy",
      scopeId: input.tenancyId,
      entityType: "payment",
      entityId: paymentId,
      action: "payment.reconciled",
      correlationId: input.correlationId,
      metadata: { amountPaise: input.amountPaise, chargeStatus },
    });

    return { paymentId, duplicate: false, chargeStatus };
  });
}

/** Holds the month's charge while the payment is written, and refuses more than is still owed. */
async function requireAmountDue(tx: DbClient, input: { chargeId: string; tenancyId: string; amountPaise: number }): Promise<void> {
  await tx.query(`SELECT id FROM charges WHERE id = $1 FOR UPDATE`, [input.chargeId]);
  const res = await tx.query<{ left: string }>(
    `SELECT (ch.amount_paise - COALESCE((SELECT SUM(pa.allocated_paise) FROM payment_allocations pa WHERE pa.charge_id = ch.id AND NOT pa.is_reversed), 0))::text AS left
     FROM charges ch WHERE ch.id = $1 AND ch.tenancy_id = $2`,
    [input.chargeId, input.tenancyId]
  );
  if (!res.rows[0]) throw new Error("NOT_OPEN");
  if (input.amountPaise > Number(res.rows[0].left)) throw new Error("PAYMENT_ABOVE_DUE");
}

async function recalculateChargeStatus(tx: DbClient, chargeId: string): Promise<string> {
  const chRes = await tx.query<{ amount_paise: string }>(
    `SELECT amount_paise::text FROM charges WHERE id = $1 LIMIT 1`,
    [chargeId]
  );
  const due = Number(chRes.rows[0]?.amount_paise ?? 0);

  const allocRes = await tx.query<{ total: string }>(
    `SELECT COALESCE(SUM(allocated_paise), 0)::text AS total
     FROM payment_allocations WHERE charge_id = $1 AND is_reversed = FALSE`,
    [chargeId]
  );
  const paid = Number(allocRes.rows[0]?.total ?? 0);
  const nextStatus = paid >= due ? "paid" : paid > 0 ? "partial" : "due";

  await tx.query(`UPDATE charges SET status = $2, version = version + 1, updated_at = NOW() WHERE id = $1`, [
    chargeId,
    nextStatus,
  ]);
  return nextStatus;
}

/** Undoes a payment typed by mistake. Its bank reference becomes free, so the right entry can use it. */
export async function reversePayment(
  db: DbClient,
  input: { paymentId: string; reason: string; actorAccountId: string; correlationId: string }
): Promise<void> {
  await db.transaction(async (tx) => {
    const payRes = await tx.query<{ id: string; tenancy_id: string; property_id: string; amount_paise: string }>(
      `UPDATE payments p SET reconciliation_status = 'reversed', provider_txn_ref = p.provider_txn_ref || ' undone ' || p.id, version = p.version + 1
       FROM tenancies t WHERE p.id = $1 AND t.id = p.tenancy_id AND p.reconciliation_status = 'reconciled'
       RETURNING p.id, p.tenancy_id, t.property_id, p.amount_paise::text`,
      [input.paymentId]
    );
    const pay = payRes.rows[0];
    if (!pay) throw new Error("PAYMENT_NOT_REVERSIBLE");

    const allocs = await tx.query<{ charge_id: string }>(
      `UPDATE payment_allocations SET is_reversed = TRUE WHERE payment_id = $1 RETURNING charge_id`,
      [pay.id]
    );
    for (const a of allocs.rows) {
      await recalculateChargeStatus(tx, a.charge_id);
    }

    const origLedger = await tx.query<{ id: string }>(
      `SELECT id FROM ledger_entries WHERE source_type = 'payment' AND source_id = $1 LIMIT 1`,
      [pay.id]
    );
    await tx.query(
      `INSERT INTO ledger_entries (
        source_type, source_id, property_id, tenancy_id, account_code, direction, amount_paise, reversal_of_entry_id, created_by
      ) VALUES ('payment_reversal', $1, $2, $3, 'rent_collected', 'debit', $4, $5, $6)`,
      [
        pay.id,
        pay.property_id,
        pay.tenancy_id,
        Number(pay.amount_paise),
        origLedger.rows[0]?.id ?? null,
        input.actorAccountId,
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      entityType: "payment",
      entityId: pay.id,
      action: "payment.reversed",
      correlationId: input.correlationId,
      metadata: { reason: input.reason },
    });
  });
}

export async function processTenancyExit(
  db: DbClient,
  input: {
    tenancyId: string;
    moveOutInspectionId: string;
    keysReturned: boolean;
    approvedDeductionsPaise: number;
    disputedPaise?: number;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ refundBalancePaise: number }> {
  if (!input.keysReturned) throw new Error("KEYS_RETURN_REQUIRED");
  return db.transaction(async (tx) => {
    const tRes = await tx.query<{ id: string; property_id: string }>(
      `UPDATE tenancies
       SET status = 'ended', move_out_inspection_id = $2, keys_returned = TRUE, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND status IN ('active', 'notice')
       RETURNING id, property_id`,
      [input.tenancyId, input.moveOutInspectionId]
    );
    const t = tRes.rows[0];
    if (!t) throw new Error("TENANCY_NOT_ACTIVE");

    const depRes = await tx.query<{ received_paise: string; expected_paise: string }>(
      `SELECT received_paise::text, expected_paise::text FROM deposit_obligations WHERE tenancy_id = $1`,
      [t.id]
    );
    const held = Number(depRes.rows[0]?.received_paise ?? 0);
    const disputed = input.disputedPaise ?? 0;
    const refundBalancePaise = held - input.approvedDeductionsPaise - disputed;
    if (refundBalancePaise < 0) throw new Error("DEDUCTION_ABOVE_DEPOSIT");

    await tx.query(
      `UPDATE deposit_obligations
       SET approved_deductions_paise = $2::bigint,
           disputed_paise = $3::bigint,
           refunded_paise = $4::bigint,
           status = CASE WHEN $3::bigint > 0 THEN 'disputed' ELSE 'settled' END,
           version = version + 1,
           updated_at = NOW()
       WHERE tenancy_id = $1`,
      [t.id, input.approvedDeductionsPaise, disputed, refundBalancePaise]
    );

    // T10: Property moves to vacant_not_ready; listing does NOT auto-publish
    await tx.query(
      `UPDATE properties
       SET occupancy_status = 'vacant_not_ready', readiness_status = 'inspection_pending', version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [t.property_id]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "tenancy",
      scopeId: t.id,
      entityType: "tenancy",
      entityId: t.id,
      action: "tenancy.ended",
      correlationId: input.correlationId,
      metadata: { refundBalancePaise, disputedPaise: disputed },
    });

    return { refundBalancePaise };
  });
}

/**
 * F42: Tenancy notice (WF12). Renewals are in rent.ts, because the owner decides on them.
 */
export async function recordTenancyNotice(
  db: DbClient,
  input: { tenancyId: string; reason: string; actorAccountId: string; correlationId: string }
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `UPDATE tenancies SET status = 'notice', version = version + 1, updated_at = NOW()
       WHERE id = $1 AND status = 'active' RETURNING id`,
      [input.tenancyId]
    );
    if (!res.rows[0]) throw new Error("TENANCY_NOT_ACTIVE");

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "tenancy",
      scopeId: input.tenancyId,
      entityType: "tenancy",
      entityId: input.tenancyId,
      action: "tenancy.notice_recorded",
      correlationId: input.correlationId,
      metadata: { reason: input.reason },
    });
  });
}
