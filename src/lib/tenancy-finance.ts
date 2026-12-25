import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";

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
    try {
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

      await tx.query(
        `INSERT INTO tenancy_parties (tenancy_id, person_id, party_role)
         VALUES ($1, $2, 'primary_tenant')`,
        [tenancyId, input.primaryTenantPersonId]
      );

      await tx.query(
        `INSERT INTO deposit_obligations (tenancy_id, expected_paise, status)
         VALUES ($1, $2, 'pending')`,
        [tenancyId, input.securityDepositPaise]
      );

      await tx.query(
        `UPDATE properties SET occupancy_status = 'occupied', version = version + 1, updated_at = NOW() WHERE id = $1`,
        [input.propertyId]
      );

      await tx.query(
        `UPDATE listings SET publication_state = 'let', version = version + 1, updated_at = NOW()
         WHERE property_id = $1 AND publication_state IN ('published', 'reserved')`,
        [input.propertyId]
      );

      await recordAudit(tx, {
        actorAccountId: input.actorAccountId,
        scopeType: "property",
        scopeId: input.propertyId,
        entityType: "tenancy",
        entityId: tenancyId,
        action: "tenancy.activated",
        correlationId: input.correlationId,
      });

      return { tenancyId };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("idx_one_active_tenancy_per_property") || msg.includes("duplicate key")) {
        throw new Error("OVERLAPPING_TENANCY_CONFLICT");
      }
      throw err;
    }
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

export async function reversePayment(
  db: DbClient,
  input: { paymentId: string; propertyId: string; reason: string; actorAccountId: string; correlationId: string }
): Promise<void> {
  await db.transaction(async (tx) => {
    const payRes = await tx.query<{ id: string; tenancy_id: string | null; amount_paise: string }>(
      `UPDATE payments SET reconciliation_status = 'reversed', version = version + 1
       WHERE id = $1 AND reconciliation_status = 'reconciled'
       RETURNING id, tenancy_id, amount_paise::text`,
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
        input.propertyId,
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
    const refundBalancePaise = Math.max(0, held - input.approvedDeductionsPaise - disputed);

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
 * F42: Tenancy notice & renewal workflows (WF12).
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

export async function renewTenancy(
  db: DbClient,
  input: {
    tenancyId: string;
    newEndDate: string;
    newMonthlyRentPaise: number;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<void> {
  await db.transaction(async (tx) => {
    const cur = await tx.query<{ id: string; end_date: string; status: string }>(
      `SELECT id, end_date, status FROM tenancies WHERE id = $1 LIMIT 1`,
      [input.tenancyId]
    );
    const t = cur.rows[0];
    if (!t || !["active", "notice"].includes(t.status)) {
      throw new Error("TENANCY_NOT_ELIGIBLE_FOR_RENEWAL");
    }
    if (new Date(input.newEndDate).getTime() <= new Date(t.end_date).getTime()) {
      throw new Error("RENEWAL_END_DATE_MUST_EXTEND_TERM");
    }

    await tx.query(
      `UPDATE tenancies
       SET end_date = $2::date,
           monthly_rent_paise = $3,
           status = 'active',
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1`,
      [input.tenancyId, input.newEndDate, input.newMonthlyRentPaise]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "tenancy",
      scopeId: input.tenancyId,
      entityType: "tenancy",
      entityId: input.tenancyId,
      action: "tenancy.renewed",
      correlationId: input.correlationId,
      metadata: { newEndDate: input.newEndDate, newMonthlyRentPaise: input.newMonthlyRentPaise },
    });
  });
}
