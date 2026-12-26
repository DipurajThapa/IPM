import type { DbClient } from "@/db/client";
import { recordAudit } from "@/lib/audit";
import { hasScopedAccess } from "@/lib/auth";
import { DEFAULT_RULES, getActiveRule } from "@/lib/rules";

async function slaHoursFor(db: DbClient, priority: string): Promise<number> {
  const slaMap = await getActiveRule<Record<string, number>>(db, "sla_hours_by_priority", { ...DEFAULT_RULES.sla_hours_by_priority });
  return slaMap[priority] ?? 72;
}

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
    const tCheck = await db.query<{ property_id: string; status: string }>(
      `SELECT property_id, status FROM tenancies WHERE id = $1 LIMIT 1`,
      [input.tenancyId]
    );
    if (!tCheck.rows[0] || tCheck.rows[0].property_id !== input.propertyId) {
      throw new Error("FORBIDDEN");
    }
    if (!["active", "notice"].includes(tCheck.rows[0].status)) throw new Error("TENANCY_NOT_ACTIVE");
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
  const slaHours = await slaHoursFor(db, priority);

  return db.transaction(async (tx) => {
    // A second tap, or the same problem sent again, joins the repair already open.
    const open = await tx.query<{ id: string }>(
      `SELECT id FROM service_requests WHERE property_id = $1 AND tenancy_id IS NOT DISTINCT FROM $2::uuid AND category = $3
         AND LOWER(TRIM(description)) = LOWER(TRIM($4)) AND status NOT IN ('closed', 'cancelled', 'resolved') LIMIT 1`,
      [input.propertyId, input.tenancyId ?? null, input.category, input.description]
    );
    if (open.rows[0]) {
      // Sent again as more urgent: the open repair takes the higher urgency and the earlier deadline.
      await tx.query(
        `UPDATE service_requests SET priority = $2, sla_due_at = LEAST(sla_due_at, NOW() + ($3 || ' hours')::interval), updated_at = NOW()
         WHERE id = $1 AND ARRAY_POSITION(ARRAY['preventive', 'standard', 'urgent', 'emergency'], $2::text) > ARRAY_POSITION(ARRAY['preventive', 'standard', 'urgent', 'emergency'], priority)`,
        [open.rows[0].id, priority, String(slaHours)]
      );
      return { requestId: open.rows[0].id };
    }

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

    const open = await tx.query(
      `SELECT 1 FROM service_requests WHERE id = $1 AND property_id = $2 AND status NOT IN ('closed', 'cancelled')`,
      [input.requestId, input.propertyId]
    );
    if (!open.rows[0]) throw new Error("NOT_OPEN");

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

/** The repairer says when they will come, or why they cannot. Only for jobs given to their own firm. */
export async function answerJob(
  db: DbClient,
  session: { accountId: string; correlationId: string },
  input: { workOrderId: string; startAt?: string; declineReason?: string; done?: true }
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query<{ property_id: string }>(
      `UPDATE work_orders wo SET status = CASE WHEN $5 THEN 'qa_pending' WHEN $3::timestamptz IS NULL THEN 'declined' ELSE 'scheduled' END,
         scheduled_start = CASE WHEN $5 THEN wo.scheduled_start ELSE $3::timestamptz END,
         scheduled_end = CASE WHEN $5 THEN wo.scheduled_end ELSE $3::timestamptz + INTERVAL '1 hour' END, cancel_reason = $4, version = version + 1, updated_at = NOW()
       WHERE wo.id = $1 AND wo.status IN ('assigned', 'accepted', 'scheduled', 'rework')
         /* A repairer may say no at any time, but no date or finished work before the owner said yes. */
         AND ((NOT $5 AND $3::timestamptz IS NULL) OR EXISTS (SELECT 1 FROM quotes q WHERE q.work_order_id = wo.id AND q.status = 'approved'))
         AND EXISTS (
         SELECT 1 FROM vendors v JOIN role_grants rg ON rg.scope_type = 'organisation' AND rg.scope_id = v.organisation_id
         WHERE v.id = wo.vendor_id AND v.status = 'active' AND rg.account_id = $2 AND rg.role = 'vendor_manager' AND rg.revoked_at IS NULL
           AND (rg.effective_until IS NULL OR rg.effective_until > NOW()))
       RETURNING wo.property_id`,
      [input.workOrderId, session.accountId, input.startAt ?? null, input.declineReason ?? null, Boolean(input.done)]
    );
    if (!res.rows[0]) throw new Error("JOB_NOT_OPEN");
    await recordAudit(tx, {
      actorAccountId: session.accountId, actorRole: "vendor_manager", scopeType: "work_order", scopeId: input.workOrderId, entityType: "work_order",
      entityId: input.workOrderId, action: input.done ? "work_order.reported_done" : input.startAt ? "work_order.scheduled" : "work_order.declined", correlationId: session.correlationId,
    });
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

/** Puts a written price in front of the owner. Nothing is approved until the owner answers. */
export async function submitQuoteForOwner(
  db: DbClient,
  input: { workOrderId: string; vendorId: string; amountPaise: number; scopeText: string; actorAccountId: string; correlationId: string }
): Promise<{ quoteId: string }> {
  return db.transaction(async (tx) => {
    await tx.query(
      `UPDATE quotes SET status = 'superseded' WHERE work_order_id = $1 AND status IN ('submitted', 'approved')`,
      [input.workOrderId]
    );
    const res = await tx.query<{ id: string; revision: number }>(
      `INSERT INTO quotes (work_order_id, vendor_id, revision, amount_paise, scope_text)
       SELECT $1::uuid, $2::uuid, COALESCE(MAX(revision), 0) + 1, $3::bigint, $4::text FROM quotes WHERE work_order_id = $1::uuid
       RETURNING id, revision`,
      [input.workOrderId, input.vendorId, input.amountPaise, input.scopeText]
    );
    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      scopeType: "work_order",
      scopeId: input.workOrderId,
      entityType: "quote",
      entityId: res.rows[0].id,
      action: "quote.sent_to_owner",
      correlationId: input.correlationId,
      metadata: { revision: res.rows[0].revision, amountPaise: input.amountPaise },
    });
    return { quoteId: res.rows[0].id };
  });
}

export async function submitCompletionAndQa(
  db: DbClient,
  input: {
    workOrderId: string;
    submittedByAccountId: string | null;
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
    const wo = await tx.query<{ approved: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM quotes q WHERE q.work_order_id = wo.id AND q.status = 'approved') AS approved FROM work_orders wo
       WHERE wo.id = $1 AND wo.status NOT IN ('draft', 'declined', 'completed', 'cancelled') FOR UPDATE`,
      [input.workOrderId]
    );
    if (!wo.rows[0]) throw new Error("NOT_OPEN");
    if (!wo.rows[0].approved) throw new Error("OWNER_APPROVAL_REQUIRED");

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

    const closed = await tx.query(
      `UPDATE service_requests
       SET status = 'closed', resolution_notes = $2, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND status NOT IN ('closed', 'cancelled') RETURNING id`,
      [input.requestId, input.resolutionNotes]
    );
    if (!closed.rows[0]) throw new Error("NOT_OPEN");

    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      entityType: "service_request",
      entityId: input.requestId,
      action: "service_request.closed",
      correlationId: input.correlationId,
    });
  });
}

/** The owner said no, or the work is no longer needed: the job, its price and the repair end together. */
export async function cancelServiceRequest(
  db: DbClient,
  input: { requestId: string; reason: string; actorAccountId: string; correlationId: string }
): Promise<void> {
  await db.transaction(async (tx) => {
    const res = await tx.query(
      `UPDATE service_requests SET status = 'cancelled', resolution_notes = $2, version = version + 1, updated_at = NOW()
       WHERE id = $1 AND status NOT IN ('closed', 'cancelled') RETURNING id`,
      [input.requestId, input.reason]
    );
    if (!res.rows[0]) throw new Error("NOT_OPEN");
    await tx.query(
      `UPDATE quotes q SET status = 'superseded' FROM work_orders w
       WHERE w.id = q.work_order_id AND w.request_id = $1 AND w.status <> 'completed' AND q.status IN ('submitted', 'approved')`,
      [input.requestId]
    );
    await tx.query(
      `UPDATE work_orders SET status = 'cancelled', cancel_reason = $2, version = version + 1, updated_at = NOW()
       WHERE request_id = $1 AND status NOT IN ('completed', 'cancelled')`,
      [input.requestId, input.reason]
    );
    await recordAudit(tx, {
      actorAccountId: input.actorAccountId,
      entityType: "service_request",
      entityId: input.requestId,
      action: "service_request.cancelled",
      correlationId: input.correlationId,
      metadata: { reason: input.reason },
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
    const woRes = await tx.query<{ status: string; property_id: string; liability: string | null }>(
      `SELECT w.status, w.property_id, sr.liability FROM work_orders w JOIN service_requests sr ON sr.id = w.request_id
       WHERE w.id = $1 AND w.vendor_id = $2 LIMIT 1 FOR UPDATE OF w`,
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
    if (!qRes.rows[0]) throw new Error("OWNER_APPROVAL_REQUIRED");
    if (input.amountPaise > Number(qRes.rows[0].amount_paise)) {
      throw new Error("INVOICE_EXCEEDS_APPROVED_QUOTE");
    }
    const billed = await tx.query(
      `SELECT 1 FROM vendor_invoices WHERE status <> 'rejected' AND (work_order_id = $1 OR (vendor_id = $2 AND LOWER(invoice_number) = LOWER($3))) LIMIT 1`,
      [input.workOrderId, input.vendorId, input.invoiceNumber]
    );
    if (billed.rows[0]) throw new Error("ALREADY_BILLED");
    // Only the owner's share comes off the owner's report. A tenant's or Ibhan's cost is kept apart.
    const account = ["tenant", "ipm"].includes(wo.liability ?? "") ? `${wo.liability}_repair_cost` : "vendor_payable";

    const invRes = await tx.query<{ id: string }>(
      `INSERT INTO vendor_invoices (vendor_id, work_order_id, invoice_number, amount_paise, status, approved_by)
       VALUES ($1, $2, $3, $4, 'approved', $5) RETURNING id`,
      [input.vendorId, input.workOrderId, input.invoiceNumber, input.amountPaise, input.actorAccountId]
    );

    await tx.query(
      `INSERT INTO ledger_entries (source_type, source_id, property_id, account_code, direction, amount_paise, created_by)
       VALUES ('vendor_invoice', $1, $2, $5, 'debit', $3, $4)`,
      [invRes.rows[0].id, wo.property_id, input.amountPaise, input.actorAccountId, account]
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

/** Totals dated up to the end of the month that no earlier report has shown, so each rupee appears in one report. */
async function unreportedTotals(tx: DbClient, propertyId: string, periodKey: string): Promise<{ rent: number; expenses: number }> {
  const later = await tx.query(`SELECT 1 FROM owner_statements WHERE property_id = $1 AND period_key >= $2 LIMIT 1`, [propertyId, periodKey]);
  if (later.rows[0]) throw new Error("REPORT_ALREADY_EXISTS");
  const res = await tx.query<{ rent: string; expenses: string }>(
    `SELECT
       COALESCE(SUM(CASE WHEN account_code <> 'rent_collected' THEN 0 WHEN direction = 'credit' THEN amount_paise ELSE -amount_paise END), 0)
         - (SELECT COALESCE(SUM(gross_rent_collected_paise), 0) FROM owner_statements WHERE property_id = $1) AS rent,
       COALESCE(SUM(CASE WHEN account_code = 'vendor_payable' AND direction = 'debit' THEN amount_paise ELSE 0 END), 0)
         - (SELECT COALESCE(SUM(approved_expenses_paise), 0) FROM owner_statements WHERE property_id = $1) AS expenses
     FROM ledger_entries
     WHERE property_id = $1 AND effective_date < ($2 || '-01')::date + interval '1 month'`,
    [propertyId, periodKey]
  );
  return { rent: Number(res.rows[0].rent), expenses: Number(res.rows[0].expenses) };
}

export async function generateOwnerStatement(
  db: DbClient,
  input: {
    propertyId: string;
    ownerPersonId: string;
    periodKey: string;
    managementFeePercent: number;
    /** Set when the agreement has a fixed monthly fee. It replaces the percentage. */
    fixedFeePaise?: number;
    /** For finding a tenant who moved in since the last report. */
    placementFeePaise?: number;
    actorAccountId: string;
    correlationId: string;
  }
): Promise<{ statementId: string; netPayablePaise: number }> {
  return db.transaction(async (tx) => {
    const { rent: grossRent, expenses } = await unreportedTotals(tx, input.propertyId, input.periodKey);
    const fee = input.fixedFeePaise ?? Math.round((grossRent * input.managementFeePercent) / 100);
    const placementFee = input.placementFeePaise ?? 0;
    const netPayablePaise = grossRent - expenses - fee - placementFee;

    const stRes = await tx.query<{ id: string }>(
      `INSERT INTO owner_statements (
        property_id, owner_person_id, period_key, gross_rent_collected_paise,
        approved_expenses_paise, management_fee_paise, net_payable_paise, placement_fee_paise, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'approved')
      RETURNING id`,
      [input.propertyId, input.ownerPersonId, input.periodKey, grossRent, expenses, fee, netPayablePaise, placementFee]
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
  const slaHours = await slaHoursFor(db, input.priority);

  return db.transaction(async (tx) => {
    const res = await tx.query<{ id: string; sla_due_at: string }>(
      `UPDATE service_requests
       SET priority = $2,
           liability = $3,
           liability_reason = $4,
           sla_due_at = created_at + ($5 || ' hours')::interval,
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
    // The clock starts again, so the old deadline does not count against the second visit.
    const due = await tx.query<{ priority: string }>(`SELECT priority FROM service_requests WHERE id = $1`, [input.requestId]);
    await tx.query(`UPDATE service_requests SET sla_due_at = NOW() + ($2 || ' hours')::interval WHERE id = $1`,
      [input.requestId, String(await slaHoursFor(tx, due.rows[0].priority))]);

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

/** The tenant who reported it can say within a week of closing that it is not fixed. */
export const CAN_REOPEN = `(sr.status = 'closed' AND EXISTS (SELECT 1 FROM audit_events e WHERE e.entity_type = 'service_request' AND e.entity_id = sr.id
  AND e.action = 'service_request.closed' AND e.occurred_at > NOW() - INTERVAL '7 days'))`;

export async function reopenAsTenant(db: DbClient, input: { requestId: string; personId: string; actorAccountId: string; correlationId: string }): Promise<void> {
  const mine = await db.query(
    `SELECT 1 FROM service_requests sr JOIN tenancies t ON t.id = sr.tenancy_id AND t.status IN ('active', 'notice')
       JOIN tenancy_parties tp ON tp.tenancy_id = t.id AND tp.person_id = $2
     WHERE sr.id = $1 AND ${CAN_REOPEN}`,
    [input.requestId, input.personId]
  );
  if (!mine.rows[0]) throw new Error("REQUEST_NOT_REOPENABLE");
  await reopenServiceRequest(db, { ...input, reason: "The tenant says it is not fixed" });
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

    // A link not yet used must not let anyone in afterwards.
    await tx.query(`UPDATE invitations SET expires_at = NOW() WHERE used_at IS NULL AND scope_type = 'organisation' AND scope_id = $1`, [vendor.organisation_id]);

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
         WHERE vendor_id = $1 AND status IN ('draft', 'assigned', 'accepted', 'scheduled', 'in_progress', 'qa_pending', 'rework')
         RETURNING id`,
        [vendor.id, input.reassignToVendorId]
      );
      reassignedOrders = reRes.rows.length;
    } else {
      const unRes = await tx.query<{ id: string }>(
        `UPDATE work_orders
         SET vendor_id = NULL, technician_id = NULL, status = 'draft', version = version + 1, updated_at = NOW()
         WHERE vendor_id = $1 AND status IN ('draft', 'assigned', 'accepted', 'scheduled', 'in_progress', 'qa_pending', 'rework')
         RETURNING id`,
        [vendor.id]
      );
      unassignedOrders = unRes.rows.length;
    }

    // A price was agreed with the old firm, so whoever takes over needs a new one approved.
    await tx.query(
      `UPDATE quotes q SET status = 'superseded' FROM work_orders w
       WHERE w.id = q.work_order_id AND q.vendor_id = $1 AND q.status IN ('submitted', 'approved') AND w.status <> 'completed'`,
      [vendor.id]
    );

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
