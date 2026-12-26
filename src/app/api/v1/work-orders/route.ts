import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireAnyRole, requireSession } from "@/lib/session-guard";
import { hasAnyActiveRole, hasScopedAccess } from "@/lib/auth";
import {
  answerJob,
  createAndAssignWorkOrder,
  submitCompletionAndQa,
} from "@/lib/service-ops";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign"),
    requestId: z.string().uuid(),
    propertyId: z.string().uuid(),
    trade: z.string().min(2),
    scopeSummary: z.string().min(3),
    vendorId: z.string().uuid(),
    technicianId: z.string().uuid().optional().nullable(),
    scheduledStart: z.string().optional().nullable(),
    scheduledEnd: z.string().optional().nullable(),
  }),
  z.object({
    action: z.literal("answer"),
    workOrderId: z.string().uuid(),
    startAt: z.string().datetime().refine((t) => new Date(t).getTime() > Date.now(), "Choose a time that has not passed.").optional(),
    declineReason: z.string().trim().min(3, "Say why, in a few words.").max(300).optional(),
    done: z.literal(true).optional(),
  }),
  z.object({
    action: z.literal("qa"),
    workOrderId: z.string().uuid(),
    submittedByAccountId: z.string().uuid().optional(),
    qaOutcome: z.enum(["passed", "rework_required"]),
    notes: z.string().optional(),
  }),
]);

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAnyRole(["admin", "vendor_manager", "technician"]);
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);

    const res = isAdmin
      ? await db.query(
          `SELECT wo.*, o.display_name AS vendor_name, c.name AS complex_name
           FROM work_orders wo
           LEFT JOIN vendors v ON v.id = wo.vendor_id
           LEFT JOIN organisations o ON o.id = v.organisation_id
           JOIN properties p ON p.id = wo.property_id
           JOIN complexes c ON c.id = p.complex_id
           ORDER BY wo.created_at DESC LIMIT 100`
        )
      : await db.query(
          `SELECT wo.id, wo.request_id, wo.property_id, wo.trade, wo.scope_summary,
                  wo.status, wo.scheduled_start, wo.scheduled_end, c.name AS complex_name, wo.cancel_reason,
                  -- What the tenant wrote and where the flat is: only for a job the owner has said yes to.
                  CASE WHEN wo.status IN ('assigned', 'accepted', 'scheduled', 'rework') AND job.ok
                    THEN NULLIF(CONCAT_WS(', ', 'Tower ' || p.block_tower, 'flat ' || p.private_unit_ref), '') END AS flat,
                  CASE WHEN wo.status NOT IN ('cancelled', 'declined') AND job.ok THEN (SELECT s.description FROM service_requests s WHERE s.id = wo.request_id) END AS problem,
                  (SELECT s.priority FROM service_requests s WHERE s.id = wo.request_id) AS priority,
                  EXISTS (SELECT 1 FROM quotes q WHERE q.work_order_id = wo.id AND q.status = 'approved') AS approved,
                  (SELECT COUNT(*)::int FROM documents d WHERE d.owner_entity_type = 'work_order' AND d.owner_entity_id = wo.id AND d.classification = 'invoice' AND d.deleted_at IS NULL) AS bills
           FROM work_orders wo
           JOIN properties p ON p.id = wo.property_id
           JOIN complexes c ON c.id = p.complex_id
           CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM quotes q WHERE q.work_order_id = wo.id AND q.status = 'approved')
             AND EXISTS (SELECT 1 FROM vendors v WHERE v.id = wo.vendor_id AND v.status = 'active') AS ok) job
           JOIN role_grants rg ON rg.account_id = $1 AND rg.revoked_at IS NULL AND (rg.effective_until IS NULL OR rg.effective_until > NOW())
           WHERE (rg.scope_type = 'work_order' AND rg.scope_id = wo.id)
              OR (rg.scope_type = 'organisation' AND EXISTS (
                  SELECT 1 FROM vendors v WHERE v.id = wo.vendor_id AND v.organisation_id = rg.scope_id
              ))
           ORDER BY wo.created_at DESC`,
          [session.accountId]
        );

    return NextResponse.json({ workOrders: res.rows, canAnswer: await hasAnyActiveRole(db, session.accountId, ["vendor_manager"]), correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid work order payload.");
    }

    const d = parsed.data;
    if (d.action === "assign") {
      const { db, session } = await requireAdmin();
      const res = await createAndAssignWorkOrder(db, {
        ...d,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: 201 });
    }

    if (d.action === "answer") {
      const { db, session } = await requireAnyRole(["vendor_manager"]);
      if ([d.startAt, d.declineReason, d.done].filter(Boolean).length !== 1) throw new ApiError(422, "VALIDATION_ERROR", "Choose a time, or say why you cannot come.");
      await answerJob(db, { accountId: session.accountId, correlationId }, d);
      return NextResponse.json({ ok: true, correlationId });
    }

    // QA review: must be admin (or independent reviewer != submitter)
    const { db, session } = await requireSession();
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);
    if (!isAdmin) {
      throw new ApiError(403, "FORBIDDEN", "Only an independent IPM reviewer can pass/reject QA.");
    }
    const res = await submitCompletionAndQa(db, {
      workOrderId: d.workOrderId,
      submittedByAccountId: d.submittedByAccountId ?? null,
      qaReviewerAccountId: session.accountId,
      qaOutcome: d.qaOutcome,
      notes: d.notes,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && ["VENDOR_NOT_ACTIVE", "VENDOR_TRADE_MISMATCH"].includes(err.message)) {
      return jsonError(new ApiError(422, err.message, err.message), correlationId);
    }
    if (err instanceof Error && err.message === "TECHNICIAN_SCHEDULE_CONFLICT") {
      return jsonError(new ApiError(409, "TECHNICIAN_SCHEDULE_CONFLICT", "Technician is double-booked."), correlationId);
    }
    if (err instanceof Error && err.message === "SELF_QA_PROHIBITED") {
      return jsonError(new ApiError(403, "SELF_QA_PROHIBITED", "Submitter cannot self-approve QA."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
