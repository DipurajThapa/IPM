import { isManager } from "@/lib/auth";
import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { todayInIndia } from "@/lib/dates";
import type { StaffActor } from "@/lib/owner-onboarding";
import { savePerson, type PersonDetails } from "@/lib/people";
import { chargeRent } from "@/lib/rent";
import { addInspectionItem, completeInspectionAndAssessReadiness, createInspection } from "@/lib/rentals";
import {
  approveVendorInvoice,
  closeServiceRequest,
  createAndAssignWorkOrder,
  registerAndApproveVendor,
  generateOwnerStatement,
  submitCompletionAndQa,
  submitQuoteForOwner,
} from "@/lib/service-ops";
import { activateTenancy, processTenancyExit, recordAndReconcilePayment } from "@/lib/tenancy-finance";

const by = (actor: StaffActor) => ({ actorAccountId: actor.accountId, correlationId: actor.correlationId });

export async function sendToOwner(
  db: DbClient,
  actor: StaffActor,
  input: { target: "listing" | "application"; id: string; summary?: string }
): Promise<void> {
  const res = input.target === "listing"
    ? await db.query<{ property_id: string }>(
        `UPDATE listings SET sent_to_owner_at = NOW(), owner_decision = NULL, owner_decided_at = NULL, version = version + 1, updated_at = NOW()
         WHERE id = $1 AND publication_state = 'draft' RETURNING property_id`,
        [input.id]
      )
    : await db.query<{ property_id: string }>(
        `UPDATE applications SET sent_to_owner_at = NOW(), owner_summary = $2, owner_decision = NULL,
           asked_deposit_paise = (SELECT l.security_deposit_paise FROM listings l WHERE l.id = applications.listing_id), status = 'under_review', version = version + 1, updated_at = NOW()
         WHERE id = $1 AND status IN ('submitted', 'under_review') RETURNING property_id`,
        [input.id, input.summary ?? null]
      );
  if (!res.rows[0]) throw new Error("NOT_OPEN");
  await recordAudit(db, {
    ...by(actor),
    actorRole: "admin",
    scopeType: "property",
    scopeId: res.rows[0].property_id,
    entityType: input.target,
    entityId: input.id,
    action: `${input.target}.sent_to_owner`,
  });
}

/** Names the repairer, writes the price down and puts it in front of the owner. */
export async function priceRepair(
  db: DbClient,
  actor: StaffActor,
  input: { requestId: string; vendorId?: string; newVendor?: string; amountPaise: number; scopeText: string; liability?: "owner" | "tenant" | "ipm"; why?: string }
): Promise<{ workOrderId: string }> {
  return db.transaction(async (tx) => {
    const req = await tx.query<{ property_id: string; category: string }>(
      `SELECT property_id, category FROM service_requests WHERE id = $1 AND status NOT IN ('closed', 'cancelled')`,
      [input.requestId]
    );
    if (!req.rows[0]) throw new Error("NOT_OPEN");
    const { property_id: propertyId, category } = req.rows[0];
    // The tenant only pays when the agreement, or what was agreed with them, says so.
    if (input.liability === "tenant" && !input.why) throw new Error("WHY_TENANT_PAYS");
    if (input.liability) await tx.query(`UPDATE service_requests SET liability = $2, liability_reason = $3 WHERE id = $1`, [input.requestId, input.liability, input.why ?? null]);

    let vendorId = input.vendorId;
    if (!vendorId && input.newVendor) {
      // A firm already on the list is the same firm, however the name is typed.
      const same = await tx.query<{ id: string }>(
        `SELECT v.id FROM vendors v JOIN organisations o ON o.id = v.organisation_id
         WHERE v.status = 'active' AND LOWER(o.display_name) = LOWER($1) AND $2 = ANY(v.service_categories) LIMIT 1`,
        [input.newVendor.trim(), category]
      );
      vendorId = same.rows[0]?.id;
    }
    if (!vendorId) {
      if (!input.newVendor) throw new Error("VENDOR_REQUIRED");
      // A new firm is a repairer the site will trust, so only a manager adds one.
      if (!(await isManager(tx, actor.accountId))) throw new Error("MANAGER_ONLY");
      ({ vendorId } = await registerAndApproveVendor(tx, {
        legalName: input.newVendor,
        displayName: input.newVendor,
        serviceCategories: [category],
        coverageLocalities: ["Joka"],
        adminAccountId: actor.accountId,
        correlationId: actor.correlationId,
      }));
    }

    const open = await tx.query<{ id: string; vendor_id: string | null }>(
      `SELECT id, vendor_id FROM work_orders WHERE request_id = $1 AND status NOT IN ('completed', 'cancelled') ORDER BY created_at DESC LIMIT 1`,
      [input.requestId]
    );
    let workOrderId: string | undefined = open.rows[0]?.id;
    if (workOrderId && open.rows[0].vendor_id !== vendorId) {
      await tx.query(`UPDATE work_orders SET status = 'cancelled', cancel_reason = 'Different repairer chosen', updated_at = NOW() WHERE id = $1`, [workOrderId]);
      await tx.query(`UPDATE quotes SET status = 'superseded' WHERE work_order_id = $1 AND status IN ('submitted', 'approved')`, [workOrderId]);
      workOrderId = undefined;
    }
    if (workOrderId) await tx.query(`UPDATE work_orders SET status = 'assigned', updated_at = NOW() WHERE id = $1 AND status = 'declined'`, [workOrderId]);
    if (!workOrderId) {
      ({ workOrderId } = await createAndAssignWorkOrder(tx, {
        requestId: input.requestId,
        propertyId,
        trade: category,
        scopeSummary: input.scopeText,
        vendorId,
        ...by(actor),
      }));
    }
    await submitQuoteForOwner(tx, { workOrderId, vendorId, amountPaise: input.amountPaise, scopeText: input.scopeText, ...by(actor) });
    return { workOrderId };
  });
}

/** Staff checked the finished work: record the check, the bill and the closing note together. */
export async function finishRepair(
  db: DbClient,
  actor: StaffActor,
  input: { workOrderId: string; invoiceNumber: string; amountPaise: number; notes: string }
): Promise<void> {
  await db.transaction(async (tx) => {
    const wo = await tx.query<{ vendor_id: string | null; request_id: string }>(
      `SELECT vendor_id, request_id FROM work_orders WHERE id = $1 AND status NOT IN ('completed', 'cancelled')`,
      [input.workOrderId]
    );
    if (!wo.rows[0]?.vendor_id) throw new Error("NOT_OPEN");
    const approved = await tx.query(`SELECT 1 FROM quotes WHERE work_order_id = $1 AND status = 'approved' LIMIT 1`, [input.workOrderId]);
    if (!approved.rows[0]) throw new Error("OWNER_APPROVAL_REQUIRED");
    await submitCompletionAndQa(tx, {
      workOrderId: input.workOrderId,
      submittedByAccountId: null,
      qaReviewerAccountId: actor.accountId,
      qaOutcome: "passed",
      notes: input.notes,
      correlationId: actor.correlationId,
    });
    await approveVendorInvoice(tx, {
      vendorId: wo.rows[0].vendor_id,
      workOrderId: input.workOrderId,
      invoiceNumber: input.invoiceNumber,
      amountPaise: input.amountPaise,
      ...by(actor),
    });
    await closeServiceRequest(tx, { requestId: wo.rows[0].request_id, resolutionNotes: input.notes, ...by(actor) });
  });
}

export async function recordVisit(
  db: DbClient,
  actor: StaffActor,
  input: {
    propertyId: string;
    inspectionType: "readiness" | "move_in" | "move_out" | "preventive";
    condition: "good" | "fair" | "defect" | "urgent_defect";
    notes: string;
    photoIds: string[];
  }
): Promise<{ inspectionId: string }> {
  return db.transaction(async (tx) => {
    const { inspectionId } = await createInspection(tx, {
      propertyId: input.propertyId,
      inspectionType: input.inspectionType,
      inspectorAccountId: actor.accountId,
      correlationId: actor.correlationId,
    });
    await tx.query(`UPDATE inspections SET summary_notes = $2 WHERE id = $1`, [inspectionId, input.notes]);
    await addInspectionItem(tx, { inspectionId, roomOrAsset: "Whole flat", conditionRating: input.condition, notes: input.notes });
    for (const [i, evidenceDocumentId] of input.photoIds.entries()) {
      await addInspectionItem(tx, { inspectionId, roomOrAsset: `Photo ${i + 1}`, conditionRating: "good", evidenceDocumentId });
    }
    await completeInspectionAndAssessReadiness(tx, { inspectionId, ...by(actor) });
    return { inspectionId };
  });
}

export async function moveTenantIn(
  db: DbClient,
  actor: StaffActor,
  input: {
    propertyId: string;
    applicationId?: string;
    /** Only for someone who lived here before Ibhan took over. A new tenant comes from an accepted application. */
    tenant?: PersonDetails;
    agreementDocumentId: string;
    notes: string;
    photoIds: string[];
    startDate: string;
    endDate: string;
    monthlyRentPaise: number;
    securityDepositPaise: number;
  }
): Promise<{ tenancyId: string }> {
  if (!input.applicationId && input.endDate < todayInIndia()) throw new Error("AGREEMENT_ALREADY_OVER");
  return db.transaction(async (tx) => {
    let personId: string | undefined;
    if (input.applicationId) {
      const app = await tx.query<{ applicant_person_id: string }>(
        `SELECT applicant_person_id FROM applications WHERE id = $1 AND property_id = $2 AND status = 'accepted'`,
        [input.applicationId, input.propertyId]
      );
      personId = app.rows[0]?.applicant_person_id;
    } else if (input.tenant) {
      personId = await savePerson(tx, actor, input.tenant);
    }
    if (!personId) throw new Error("TENANT_REQUIRED");
    const { inspectionId } = await recordVisit(tx, actor, {
      propertyId: input.propertyId,
      inspectionType: "move_in",
      condition: "good",
      notes: input.notes,
      photoIds: input.photoIds,
    });
    return activateTenancy(tx, { ...input, primaryTenantPersonId: personId, moveInInspectionId: inspectionId, ...by(actor) });
  });
}

/** The last visit with the tenant: condition, photos, keys back and what comes off the deposit. */
export async function moveTenantOut(
  db: DbClient,
  actor: StaffActor,
  input: { tenancyId: string; condition: "good" | "fair" | "defect" | "urgent_defect"; notes: string; photoIds: string[]; keysReturned: true; approvedDeductionsPaise: number; leftOn?: string }
): Promise<{ refundBalancePaise: number; unusedRentPaise: number }> {
  return db.transaction(async (tx) => {
    const t = await tx.query<{ property_id: string }>(`SELECT property_id FROM tenancies WHERE id = $1 AND status IN ('active', 'notice')`, [input.tenancyId]);
    if (!t.rows[0]) throw new Error("TENANCY_NOT_ACTIVE");
    const { inspectionId } = await recordVisit(tx, actor, { ...input, propertyId: t.rows[0].property_id, inspectionType: "move_out" });
    return processTenancyExit(tx, { ...input, moveOutInspectionId: inspectionId, ...by(actor) });
  });
}

/** Writes down that a month's rent is due and, when it reached the owner, the bank reference. */
export async function recordRent(
  db: DbClient,
  actor: StaffActor,
  input: { tenancyId: string; periodKey: string; amountPaise?: number; reference?: string; receivedOn?: string }
): Promise<{ chargeStatus: string }> {
  return db.transaction(async (tx) => {
    const { chargeId, propertyId } = await chargeRent(tx, { tenancyId: input.tenancyId, periodKey: input.periodKey, ...by(actor) });
    if (input.receivedOn && input.receivedOn > todayInIndia()) throw new Error("DATE_IN_FUTURE");
    if (!input.amountPaise) return { chargeStatus: "due" };
    if (!input.reference) throw new Error("REFERENCE_REQUIRED");
    const paid = await recordAndReconcilePayment(tx, {
      tenancyId: input.tenancyId,
      propertyId,
      chargeId,
      providerTxnRef: input.reference,
      receivedOn: input.receivedOn,
      amountPaise: input.amountPaise,
      ...by(actor),
    });
    if (paid.duplicate) throw new Error("PAYMENT_ALREADY_RECORDED");
    return { chargeStatus: paid.chargeStatus };
  });
}

/** The deposit reached the owner. Without this the refund at move-out would come to nothing. */
export async function recordDeposit(db: DbClient, actor: StaffActor, input: { tenancyId: string; amountPaise: number; reference: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query(
      `UPDATE deposit_obligations SET received_paise = received_paise + $2::bigint, status = 'held', version = version + 1, updated_at = NOW()
       WHERE tenancy_id = $1 AND status IN ('pending', 'held') AND received_paise + $2::bigint <= expected_paise
         AND EXISTS (SELECT 1 FROM tenancies t WHERE t.id = $1 AND t.status IN ('active', 'notice')) RETURNING id`,
      [input.tenancyId, input.amountPaise]
    );
    if (!res.rows[0]) throw new Error("DEPOSIT_ABOVE_AGREED");
    const used = await tx.query(`SELECT 1 FROM deposit_receipts WHERE LOWER(reference) = LOWER($1) AND undone_at IS NULL`, [input.reference]);
    const rent = await tx.query(`SELECT 1 FROM payments WHERE LOWER(provider_txn_ref) = LOWER($1)`, [input.reference]);
    if (used.rows[0] || rent.rows[0]) throw new Error("PAYMENT_ALREADY_RECORDED");
    await tx.query(`INSERT INTO deposit_receipts (tenancy_id, amount_paise, reference, recorded_by) VALUES ($1, $2, $3, $4)`, [input.tenancyId, input.amountPaise, input.reference, actor.accountId]);
    await recordAudit(tx, {
      ...by(actor), actorRole: "admin", scopeType: "tenancy", scopeId: input.tenancyId, entityType: "deposit",
      entityId: input.tenancyId, action: "deposit.received", metadata: { amountPaise: input.amountPaise, reference: input.reference },
    });
  });
}

/** Undoes a deposit typed by mistake, while the tenancy is still running. */
export async function undoDeposit(db: DbClient, actor: StaffActor, input: { receiptId: string; reason: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ tenancy_id: string; amount: string }>(
      `UPDATE deposit_receipts r SET undone_at = NOW() FROM tenancies t
       WHERE r.id = $1 AND r.undone_at IS NULL AND t.id = r.tenancy_id AND t.status IN ('active', 'notice')
       RETURNING r.tenancy_id, r.amount_paise::text AS amount`,
      [input.receiptId]
    );
    const receipt = res.rows[0];
    if (!receipt) throw new Error("NOT_OPEN");
    await tx.query(
      `UPDATE deposit_obligations SET received_paise = received_paise - $2::bigint, status = CASE WHEN received_paise - $2::bigint = 0 THEN 'pending' ELSE 'held' END,
         version = version + 1, updated_at = NOW() WHERE tenancy_id = $1`,
      [receipt.tenancy_id, receipt.amount]
    );
    await recordAudit(tx, {
      ...by(actor), actorRole: "admin", scopeType: "tenancy", scopeId: receipt.tenancy_id, entityType: "deposit",
      entityId: input.receiptId, action: "deposit.undone", metadata: { amountPaise: Number(receipt.amount), reason: input.reason },
    });
  });
}

/** The owner gave the rest of the deposit back to the tenant who left. */
export async function recordDepositReturn(db: DbClient, actor: StaffActor, input: { tenancyId: string; reference: string }): Promise<void> {
  // One payment to the tenant, so the owner answers about unused rent first.
  const open = await db.query(`SELECT 1 FROM deposit_obligations WHERE tenancy_id = $1 AND unused_rent_status = 'waiting'`, [input.tenancyId]);
  if (open.rows[0]) throw new Error("UNUSED_RENT_WAITING");
  const bill = await db.query(`SELECT 1 FROM tenant_bills WHERE tenancy_id = $1 AND status = 'waiting'`, [input.tenancyId]);
  if (bill.rows[0]) throw new Error("TENANT_BILL_WAITING");
  const res = await db.query<{ amount: string }>(
    `UPDATE deposit_obligations SET returned_at = NOW(), return_reference = $2, version = version + 1, updated_at = NOW()
     WHERE tenancy_id = $1 AND returned_at IS NULL AND refunded_paise > 0 AND unused_rent_status IS DISTINCT FROM 'waiting'
       AND NOT EXISTS (SELECT 1 FROM tenant_bills b WHERE b.tenancy_id = $1 AND b.status = 'waiting') RETURNING refunded_paise::text AS amount`,
    [input.tenancyId, input.reference]
  );
  if (!res.rows[0]) throw new Error("NOT_OPEN");
  await recordAudit(db, {
    ...by(actor), actorRole: "admin", scopeType: "tenancy", scopeId: input.tenancyId, entityType: "deposit",
    entityId: input.tenancyId, action: "deposit.returned", metadata: { amountPaise: Number(res.rows[0].amount), reference: input.reference },
  });
}

/** Tenants Ibhan found under this agreement whose finding fee has not been on a report yet. */
async function newlyFoundTenants(tx: DbClient, input: { propertyId: string; periodKey: string }): Promise<string[]> {
  const res = await tx.query<{ id: string }>(
    `SELECT t.id FROM tenancies t JOIN management_agreements ma ON ma.property_id = t.property_id AND ma.status = 'active'
     WHERE t.property_id = $1 AND t.application_id IS NOT NULL AND t.finding_fee_reported_at IS NULL AND t.status IN ('active', 'notice', 'ended')
       AND t.created_at >= ma.effective_from AND TO_CHAR(t.start_date, 'YYYY-MM') <= $2 FOR UPDATE OF t`,
    [input.propertyId, input.periodKey]
  );
  return res.rows.map((t) => t.id);
}

/** The month's report, with the fees taken from the running agreement. The fee for finding a tenant appears once. */
export async function sendMonthlyReport(db: DbClient, actor: StaffActor, input: { propertyId: string; periodKey: string }): Promise<{ statementId: string }> {
  if (input.periodKey > todayInIndia().slice(0, 7)) throw new Error("DATE_IN_FUTURE");
  return db.transaction(async (tx) => {
    const res = await tx.query<{ owner_person_id: string; fee_type: string; fee_value: number; placement: string; before: boolean }>(
      `SELECT $2 < TO_CHAR(effective_from, 'YYYY-MM') AS before, owner_person_id, fee_type, fee_value::float8 AS fee_value, placement_fee_paise::text AS placement FROM management_agreements WHERE property_id = $1 AND status = 'active'`,
      [input.propertyId, input.periodKey]
    );
    const agreement = res.rows[0];
    if (!agreement || agreement.before) throw new Error("NOT_MANAGED_YET");
    const found = await newlyFoundTenants(tx, input);
    const { statementId } = await generateOwnerStatement(tx, {
      ...input,
      ownerPersonId: agreement.owner_person_id,
      managementFeePercent: agreement.fee_type === "percentage" ? agreement.fee_value : 0,
      fixedFeePaise: agreement.fee_type === "fixed_paise" ? agreement.fee_value : undefined,
      placementFeePaise: Number(agreement.placement) * found.length,
      ...by(actor),
    });
    await tx.query(`UPDATE tenancies SET finding_fee_reported_at = NOW() WHERE id = ANY($1::uuid[])`, [found]);
    return { statementId };
  });
}

export async function markFeePaid(db: DbClient, actor: StaffActor, input: { statementId: string; reference: string }): Promise<void> {
  const res = await db.query<{ property_id: string }>(
    `UPDATE owner_statements SET status = 'settled', payout_ref = $2, settled_at = NOW(), version = version + 1
     WHERE id = $1 AND status = 'approved' RETURNING property_id`,
    [input.statementId, input.reference]
  );
  if (!res.rows[0]) throw new Error("NOT_OPEN");
  await recordAudit(db, {
    ...by(actor),
    actorRole: "admin",
    scopeType: "property",
    scopeId: res.rows[0].property_id,
    entityType: "owner_statement",
    entityId: input.statementId,
    action: "owner_statement.fee_paid",
  });
}
