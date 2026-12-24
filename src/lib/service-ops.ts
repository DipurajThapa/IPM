import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { hasScopedAccess } from "@/lib/auth";
import { DEFAULT_RULES, getActiveRule } from "@/lib/rules";

export async function createServiceRequest(
  db: DbClient,
  input: {
    propertyId: string;
    tenancyId?: string | null;
    requesterAccountId: string;
    category: string;
    description: string;
    priority?: "emergency" | "urgent" | "standard" | "preventive";
    correlationId: string;
  }
): Promise<{ requestId: string }> {
  if (input.tenancyId) {
    const tCheck = await db.query<{ property_id: string }>(
      `SELECT property_id FROM tenancies WHERE id = $1 LIMIT 1`,
      [input.tenancyId]
    );
    if (!tCheck.rows[0] || tCheck.rows[0].property_id !== input.propertyId) {
      throw new Error("FORBIDDEN");
    }
  }

  const isAdmin = await hasScopedAccess(db, input.requesterAccountId, ["admin"]);
  const isOwner = await hasScopedAccess(db, input.requesterAccountId, ["owner", "owner_rep"], {
    scopeType: "property",
    scopeId: input.propertyId,
  });
  const isTenant = input.tenancyId
    ? await hasScopedAccess(db, input.requesterAccountId, ["tenant"], {
        scopeType: "tenancy",
        scopeId: input.tenancyId,
      })
    : false;

  if (!isAdmin && !isOwner && !isTenant) {
    throw new Error("FORBIDDEN");
  }

  const priority = input.priority ?? "standard";
  const slaMap = await getActiveRule<Record<string, number>>(
    db,
    "sla_hours_by_priority",
    { ...DEFAULT_RULES.sla_hours_by_priority }
  );
  const slaHours = slaMap[priority] ?? 72;

  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `INSERT INTO service_requests (
        property_id, tenancy_id, requester_account_id, category, description, priority, sla_due_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW() + ($7 || ' hours')::interval) RETURNING id`,
      [
        input.propertyId,
        input.tenancyId ?? null,
        input.requesterAccountId,
        input.category,
        input.description,
        priority,
        String(slaHours),
      ]
    );
    await recordAudit(tx, {
      actorAccountId: input.requesterAccountId,
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "service_request",
      entityId: res.rows[0].id,
      action: "service_request.created",
      correlationId: input.correlationId,
    });
    return { requestId: res.rows[0].id };
  });
}

export async function registerAndApproveVendor(
  db: DbClient,
  input: {
    legalName: string;
    displayName: string;
    serviceCategories: string[];
    coverageLocalities: string[];
    adminAccountId: string;
    correlationId: string;
  }
): Promise<{ vendorId: string; organisationId: string }> {
  return db.transaction(async (tx) => {
    const orgRes = await tx.query<{ id: string }>(
      `INSERT INTO organisations (org_type, legal_name, display_name, status)
       VALUES ('vendor', $1, $2, 'active') RETURNING id`,
      [input.legalName, input.displayName]
    );
    const orgId = orgRes.rows[0].id;

    const vRes = await tx.query<{ id: string }>(
      `INSERT INTO vendors (organisation_id, service_categories, coverage_localities, status, approved_by, approved_at)
       VALUES ($1, $2, $3, 'active', $4, NOW()) RETURNING id`,
      [orgId, input.serviceCategories, input.coverageLocalities, input.adminAccountId]
    );

    await recordAudit(tx, {
      actorAccountId: input.adminAccountId,
      entityType: "vendor",
      entityId: vRes.rows[0].id,
      action: "vendor.approved",
      correlationId: input.correlationId,
    });

    return { vendorId: vRes.rows[0].id, organisationId: orgId };
  });
}

export async function createAndAssignWorkOrder(
  db: DbClient,
  input: {
    requestId: string;
    propertyId: string;
    trade: string;
    scopeSummary: string;
    vendorId: string;
    technicianId?: string | null;
    scheduledStart?: string | null;
    scheduledEnd?: string | null;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ workOrderId: string }> {
  return db.transaction(async (tx) => {
    const vRes = await tx.query<{ status: string; service_categories: string[] }>(
      `SELECT status, service_categories FROM vendors WHERE id = $1 LIMIT 1`,
      [input.vendorId]
    );
    const vendor = vRes.rows[0];
    if (!vendor || vendor.status !== "active") {
      throw new Error("VENDOR_NOT_ACTIVE");
    }
    if (!vendor.service_categories.includes(input.trade)) {
      throw new Error("VENDOR_TRADE_MISMATCH");
    }

    if (input.technicianId && input.scheduledStart && input.scheduledEnd) {
      const conflict = await tx.query<{ id: string }>(
        `SELECT id FROM work_orders
         WHERE technician_id = $1
           AND status IN ('assigned', 'accepted', 'scheduled', 'in_progress')
           AND scheduled_start < $3::timestamptz
           AND scheduled_end > $2::timestamptz
         LIMIT 1`,
        [input.technicianId, input.scheduledStart, input.scheduledEnd]
      );
      if (conflict.rows[0]) {
        throw new Error("TECHNICIAN_SCHEDULE_CONFLICT");
      }
    }

    const woRes = await tx.query<{ id: string }>(
      `INSERT INTO work_orders (
        request_id, property_id, trade, scope_summary, vendor_id, technician_id,
        scheduled_start, scheduled_end, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8::timestamptz, 'assigned')
      RETURNING id`,
      [
        input.requestId,
        input.propertyId,
        input.trade,
        input.scopeSummary,
        input.vendorId,
        input.technicianId ?? null,
        input.scheduledStart ?? null,
        input.scheduledEnd ?? null,
      ]
    );

    await tx.query(
      `UPDATE service_requests SET status = 'in_progress', version = version + 1, updated_at = NOW() WHERE id = $1`,
      [input.requestId]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "work_order",
      scopeId: woRes.rows[0].id,
      entityType: "work_order",
      entityId: woRes.rows[0].id,
      action: "work_order.assigned",
      correlationId: input.correlationId,
    });

    return { workOrderId: woRes.rows[0].id };
  });
}

export async function submitAndDecideQuote(
  db: DbClient,
  input: {
    workOrderId: string;
    vendorId: string;
    revision: number;
    amountPaise: number;
    scopeText: string;
    approverAccountId: string;
    decision: "approved" | "rejected";
    correlationId: string;
  }
): Promise<{ quoteId: string }> {
  return db.transaction(async (tx) => {
    // Supersede any prior approved/submitted quotes on new revision (T16)
    await tx.query(
      `UPDATE quotes SET status = 'superseded' WHERE work_order_id = $1 AND status IN ('submitted', 'approved')`,
      [input.workOrderId]
    );

    const qRes = await tx.query<{ id: string }>(
      `INSERT INTO quotes (work_order_id, vendor_id, revision, amount_paise, scope_text, status, decided_by, decided_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) RETURNING id`,
      [
        input.workOrderId,
        input.vendorId,
        input.revision,
        input.amountPaise,
        input.scopeText,
        input.decision,
        input.approverAccountId,
      ]
    );

    await recordAudit(tx, {
      actorAccountId: input.approverAccountId,
      scopeType: "work_order",
      scopeId: input.workOrderId,
      entityType: "quote",
      entityId: qRes.rows[0].id,
      action: `quote.${input.decision}`,
      correlationId: input.correlationId,
      metadata: { revision: input.revision, amountPaise: input.amountPaise },
    });

    return { quoteId: qRes.rows[0].id };
  });
}

export async function submitCompletionAndQa(
  db: DbClient,
  input: {
    workOrderId: string;
    submittedByAccountId: string;
    qaReviewerAccountId: string;
    qaOutcome: "passed" | "rework_required";
    notes?: string;
    correlationId: string;
  }
): Promise<{ evidenceId: string }> {
  // R10 / T21: Vendor/technician cannot self-approve QA
  if (input.submittedByAccountId === input.qaReviewerAccountId) {
    throw new Error("SELF_QA_PROHIBITED");
  }

  return db.transaction(async (tx) => {
    const evRes = await tx.query<{ id: string }>(
      `INSERT INTO completion_evidences (
        work_order_id, submitted_by, notes, qa_status, qa_reviewer_account_id, reviewed_at
      ) VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING id`,
      [
        input.workOrderId,
        input.submittedByAccountId,
        input.notes ?? null,
        input.qaOutcome,
        input.qaReviewerAccountId,
      ]
    );

    const nextWoStatus = input.qaOutcome === "passed" ? "completed" : "rework";
    await tx.query(
      `UPDATE work_orders SET status = $2, version = version + 1, updated_at = NOW() WHERE id = $1`,
      [input.workOrderId, nextWoStatus]
    );

    await recordAudit(tx, {
      actorAccountId: input.qaReviewerAccountId,
      scopeType: "work_order",
      scopeId: input.workOrderId,
      entityType: "work_order",
      entityId: input.workOrderId,
      action: `work_order.qa_${input.qaOutcome}`,
      correlationId: input.correlationId,
    });

    return { evidenceId: evRes.rows[0].id };
  });
}

export async function closeServiceRequest(
  db: DbClient,
  input: {
    requestId: string;
    resolutionNotes: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<void> {
  await db.transaction(async (tx) => {
    // R11 / T12 / T15: All non-cancelled child work orders must be completed
    const openChildren = await tx.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM work_orders
       WHERE request_id = $1 AND status NOT IN ('completed', 'cancelled')`,
      [input.requestId]
    );
    if (Number(openChildren.rows[0].cnt) > 0) {
      throw new Error("OPEN_WORK_ORDERS_EXIST");
    }

    await tx.query(
      `UPDATE service_requests
       SET status = 'closed', resolution_notes = $2, version = version + 1, updated_at = NOW()
       WHERE id = $1`,
      [input.requestId, input.resolutionNotes]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      entityType: "service_request",
      entityId: input.requestId,
      action: "service_request.closed",
      correlationId: input.correlationId,
    });
  });
}

export async function approveVendorInvoice(
  db: DbClient,
  input: {
    vendorId: string;
    workOrderId: string;
    invoiceNumber: string;
    amountPaise: number;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ invoiceId: string }> {
  return db.transaction(async (tx) => {
    const woRes = await tx.query<{ status: string; property_id: string }>(
      `SELECT status, property_id FROM work_orders WHERE id = $1 AND vendor_id = $2 LIMIT 1`,
      [input.workOrderId, input.vendorId]
    );
    const wo = woRes.rows[0];
    if (!wo || wo.status !== "completed") {
      throw new Error("WORK_ORDER_NOT_QA_COMPLETED");
    }

    const qRes = await tx.query<{ amount_paise: string }>(
      `SELECT amount_paise::text FROM quotes WHERE work_order_id = $1 AND status = 'approved' LIMIT 1`,
      [input.workOrderId]
    );
    if (qRes.rows[0] && input.amountPaise > Number(qRes.rows[0].amount_paise)) {
      throw new Error("INVOICE_EXCEEDS_APPROVED_QUOTE");
    }

    const invRes = await tx.query<{ id: string }>(
      `INSERT INTO vendor_invoices (vendor_id, work_order_id, invoice_number, amount_paise, status, approved_by)
       VALUES ($1, $2, $3, $4, 'approved', $5) RETURNING id`,
      [input.vendorId, input.workOrderId, input.invoiceNumber, input.amountPaise, input.actorAccountId]
    );

    await tx.query(
      `INSERT INTO ledger_entries (source_type, source_id, property_id, account_code, direction, amount_paise, created_by)
       VALUES ('vendor_invoice', $1, $2, 'vendor_payable', 'debit', $3, $4)`,
      [invRes.rows[0].id, wo.property_id, input.amountPaise, input.actorAccountId]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "work_order",
      scopeId: input.workOrderId,
      entityType: "vendor_invoice",
      entityId: invRes.rows[0].id,
      action: "vendor_invoice.approved",
      correlationId: input.correlationId,
      metadata: { amountPaise: input.amountPaise },
    });

    return { invoiceId: invRes.rows[0].id };
  });
}

export async function generateOwnerStatement(
  db: DbClient,
  input: {
    propertyId: string;
    ownerPersonId: string;
    periodKey: string;
    managementFeePercent: number;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ statementId: string; netPayablePaise: number }> {
  return db.transaction(async (tx) => {
    const rentRes = await tx.query<{ total: string }>(
      `SELECT COALESCE(SUM(amount_paise), 0)::text AS total
       FROM ledger_entries
       WHERE property_id = $1 AND account_code = 'rent_collected' AND direction = 'credit'`,
      [input.propertyId]
    );
    const revRes = await tx.query<{ total: string }>(
      `SELECT COALESCE(SUM(amount_paise), 0)::text AS total
       FROM ledger_entries
       WHERE property_id = $1 AND account_code = 'rent_collected' AND direction = 'debit'`,
      [input.propertyId]
    );
    const expRes = await tx.query<{ total: string }>(
      `SELECT COALESCE(SUM(amount_paise), 0)::text AS total
       FROM ledger_entries
       WHERE property_id = $1 AND account_code = 'vendor_payable' AND direction = 'debit'`,
      [input.propertyId]
    );

    const grossRent = Math.max(0, Number(rentRes.rows[0].total) - Number(revRes.rows[0].total));
    const expenses = Number(expRes.rows[0].total);
    const fee = Math.round((grossRent * input.managementFeePercent) / 100);
    const netPayablePaise = grossRent - expenses - fee;

    const stRes = await tx.query<{ id: string }>(
      `INSERT INTO owner_statements (
        property_id, owner_person_id, period_key, gross_rent_collected_paise,
        approved_expenses_paise, management_fee_paise, net_payable_paise, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'approved')
      RETURNING id`,
      [input.propertyId, input.ownerPersonId, input.periodKey, grossRent, expenses, fee, netPayablePaise]
    );

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: input.propertyId,
      entityType: "owner_statement",
      entityId: stRes.rows[0].id,
      action: "owner_statement.generated",
      correlationId: input.correlationId,
      metadata: { periodKey: input.periodKey, netPayablePaise },
    });

    return { statementId: stRes.rows[0].id, netPayablePaise };
  });
}

export async function createPreventiveTask(
  db: DbClient,
  input: { propertyId: string; taskType: string; periodKey: string; dueDate: string }
): Promise<{ taskId: string; created: boolean }> {
  const existing = await db.query<{ id: string }>(
    `SELECT id FROM recurring_schedules WHERE property_id = $1 AND task_type = $2 AND period_key = $3 LIMIT 1`,
    [input.propertyId, input.taskType, input.periodKey]
  );
  if (existing.rows[0]) {
    return { taskId: existing.rows[0].id, created: false };
  }
  const res = await db.query<{ id: string }>(
    `INSERT INTO recurring_schedules (property_id, task_type, period_key, due_date)
     VALUES ($1, $2, $3, $4::date) RETURNING id`,
    [input.propertyId, input.taskType, input.periodKey, input.dueDate]
  );
  return { taskId: res.rows[0].id, created: true };
}

/**
 * F28: Request triage, SLA calculation from F50 rules, and contractual liability.
 */
export async function triageServiceRequest(
  db: DbClient,
  input: {
    requestId: string;
    priority: "emergency" | "urgent" | "standard" | "preventive";
    liability: "owner" | "tenant" | "ipm" | "shared";
    liabilityReason: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ slaDueAt: string }> {
  const slaMap = await getActiveRule<Record<string, number>>(
    db,
    "sla_hours_by_priority",
    { ...DEFAULT_RULES.sla_hours_by_priority }
  );
  const slaHours = slaMap[input.priority] ?? 72;

  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string; sla_due_at: string }>(
      `UPDATE service_requests
       SET priority = $2,
           liability = $3,
           liability_reason = $4,
           sla_due_at = NOW() + ($5 || ' hours')::interval,
           status = CASE WHEN status = 'submitted' THEN 'triaged' ELSE status END,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, sla_due_at::text`,
      [input.requestId, input.priority, input.liability, input.liabilityReason, String(slaHours)]
    );
    if (!res.rows[0]) throw new Error("REQUEST_NOT_FOUND");

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      entityType: "service_request",
      entityId: input.requestId,
      action: "service_request.triaged",
      correlationId: input.correlationId,
      metadata: { priority: input.priority, liability: input.liability, slaHours },
    });

    return { slaDueAt: res.rows[0].sla_due_at };
  });
}

/**
 * F38: Reopen a closed or resolved service request with audit history.
 */
export async function reopenServiceRequest(
  db: DbClient,
  input: { requestId: string; reason: string; actorAccountId: string; correlationId: string }
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ id: string }>(
      `UPDATE service_requests
       SET status = 'reopened',
           resolution_notes = COALESCE(resolution_notes, '') || ' [Reopened: ' || $2::text || ']',
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1 AND status IN ('closed', 'resolved')
       RETURNING id`,
      [input.requestId, input.reason]
    );
    if (!res.rows[0]) throw new Error("REQUEST_NOT_REOPENABLE");

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      entityType: "service_request",
      entityId: input.requestId,
      action: "service_request.reopened",
      correlationId: input.correlationId,
      metadata: { reason: input.reason },
    });
  });
}

/**
 * F30 / T22: Vendor offboarding, access revocation, and open work order reassignment.
 */
export async function offboardVendor(
  db: DbClient,
  input: {
    vendorId: string;
    reassignToVendorId?: string | null;
    reason: string;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ reassignedOrders: number; unassignedOrders: number; revokedAccounts: number }> {
  return db.transaction(async (tx) => {
    const vRes = await tx.query<{ id: string; organisation_id: string }>(
      `UPDATE vendors SET status = 'offboarded', version = version + 1, updated_at = NOW()
       WHERE id = $1 AND status <> 'offboarded'
       RETURNING id, organisation_id`,
      [input.vendorId]
    );
    const vendor = vRes.rows[0];
    if (!vendor) throw new Error("VENDOR_NOT_FOUND");

    await tx.query(`UPDATE organisations SET status = 'offboarded', updated_at = NOW() WHERE id = $1`, [
      vendor.organisation_id,
    ]);
    await tx.query(`UPDATE technicians SET is_active = FALSE WHERE vendor_id = $1`, [vendor.id]);

    // Revoke vendor_manager & technician grants + sessions
    const accRes = await tx.query<{ account_id: string }>(
      `UPDATE role_grants SET revoked_at = NOW()
       WHERE revoked_at IS NULL
         AND (
           (scope_type = 'organisation' AND scope_id = $1)
           OR account_id IN (SELECT account_id FROM technicians WHERE vendor_id = $2 AND account_id IS NOT NULL)
         )
       RETURNING account_id`,
      [vendor.organisation_id, vendor.id]
    );
    const revokedIds = Array.from(new Set(accRes.rows.map((r) => r.account_id)));
    for (const accId of revokedIds) {
      await tx.query(`UPDATE sessions SET revoked_at = NOW() WHERE account_id = $1 AND revoked_at IS NULL`, [
        accId,
      ]);
    }

    let reassignedOrders = 0;
    let unassignedOrders = 0;

    if (input.reassignToVendorId) {
      const target = await tx.query<{ id: string; status: string }>(
        `SELECT id, status FROM vendors WHERE id = $1 AND status = 'active' LIMIT 1`,
        [input.reassignToVendorId]
      );
      if (!target.rows[0]) throw new Error("REASSIGN_TARGET_VENDOR_NOT_ACTIVE");

      const reRes = await tx.query<{ id: string }>(
        `UPDATE work_orders
         SET vendor_id = $2, technician_id = NULL, status = 'assigned', version = version + 1, updated_at = NOW()
         WHERE vendor_id = $1 AND status IN ('draft', 'assigned', 'accepted', 'scheduled', 'in_progress', 'rework')
         RETURNING id`,
        [vendor.id, input.reassignToVendorId]
      );
      reassignedOrders = reRes.rows.length;
    } else {
      const unRes = await tx.query<{ id: string }>(
        `UPDATE work_orders
         SET vendor_id = NULL, technician_id = NULL, status = 'draft', version = version + 1, updated_at = NOW()
         WHERE vendor_id = $1 AND status IN ('draft', 'assigned', 'accepted', 'scheduled', 'in_progress', 'rework')
         RETURNING id`,
        [vendor.id]
      );
      unassignedOrders = unRes.rows.length;
    }

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      actorRole: "admin",
      entityType: "vendor",
      entityId: vendor.id,
      action: "vendor.offboarded",
      correlationId: input.correlationId,
      metadata: {
        reason: input.reason,
        reassignedOrders,
        unassignedOrders,
        revokedAccounts: revokedIds.length,
      },
    });

    return { reassignedOrders, unassignedOrders, revokedAccounts: revokedIds.length };
  });
}

/**
 * F39: Complete preventive maintenance task and mark overdue tasks.
 */
export async function completePreventiveTask(
  db: DbClient,
  input: {
    taskId: string;
    linkedInspectionId?: string | null;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ id: string; property_id: string }>(
      `UPDATE recurring_schedules
       SET status = 'completed', linked_inspection_id = COALESCE($2, linked_inspection_id)
       WHERE id = $1 RETURNING id, property_id`,
      [input.taskId, input.linkedInspectionId ?? null]
    );
    if (!res.rows[0]) throw new Error("PREVENTIVE_TASK_NOT_FOUND");

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "property",
      scopeId: res.rows[0].property_id,
      entityType: "recurring_schedule",
      entityId: input.taskId,
      action: "preventive_task.completed",
      correlationId: input.correlationId,
    });
  });
}

export async function markOverduePreventiveTasks(db: DbClient): Promise<number> {
  const res = await db.query<{ id: string }>(
    `UPDATE recurring_schedules SET status = 'overdue'
     WHERE status = 'due' AND due_date < CURRENT_DATE
     RETURNING id`
  );
  return res.rows.length;
}
