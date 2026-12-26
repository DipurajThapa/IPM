import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import {
  CAN_REOPEN,
  closeServiceRequest,
  reopenAsTenant,
  createServiceRequest,
  reopenServiceRequest,
  triageServiceRequest,
} from "@/lib/service-ops";
import { OWNED_FLATS } from "@/lib/owner-decisions";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    propertyId: z.string().uuid(),
    tenancyId: z.string().uuid().optional().nullable(),
    category: z.string().min(2).max(60),
    description: z.string().min(5).max(1000),
    priority: z.enum(["emergency", "urgent", "standard", "preventive"]).optional(),
  }),
  z.object({
    action: z.literal("triage"),
    requestId: z.string().uuid(),
    priority: z.enum(["emergency", "urgent", "standard", "preventive"]),
    liability: z.enum(["owner", "tenant", "ipm"]),
    liabilityReason: z.string().min(2),
  }),
  z.object({
    action: z.literal("close"),
    requestId: z.string().uuid(),
    resolutionNotes: z.string().min(3),
  }),
  z.object({
    action: z.literal("reopen"),
    requestId: z.string().uuid(),
    reason: z.string().min(3),
  }),
]);

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireSession();
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);

    const res = isAdmin
      ? await db.query(
          `SELECT sr.*, c.name AS complex_name, p.private_unit_ref
           FROM service_requests sr
           JOIN properties p ON p.id = sr.property_id
           JOIN complexes c ON c.id = p.complex_id
           ORDER BY sr.created_at DESC LIMIT 100`
        )
      : await db.query(
          `SELECT sr.id, sr.property_id, sr.tenancy_id, sr.category, sr.description,
                  sr.priority, sr.status, sr.resolution_notes, sr.created_at, sr.liability, sr.liability_reason,
                  c.name AS complex_name,
                  (SELECT w.scheduled_start FROM work_orders w WHERE w.request_id = sr.id AND w.status = 'scheduled' ORDER BY w.created_at DESC LIMIT 1) AS coming_at,
                  (${CAN_REOPEN} AND sr.tenancy_id IN (SELECT me.tenancy_id FROM tenancy_parties me JOIN tenancies mt ON mt.id = me.tenancy_id WHERE me.person_id = $2 AND mt.status IN ('active', 'notice'))) AS can_reopen,
                  (SELECT b.status FROM tenant_bills b WHERE b.request_id = sr.id ORDER BY b.created_at DESC LIMIT 1) AS bill_status,
                  (SELECT b.amount_paise FROM tenant_bills b WHERE b.request_id = sr.id ORDER BY b.created_at DESC LIMIT 1) AS bill_paise
           FROM service_requests sr
           JOIN properties p ON p.id = sr.property_id
           JOIN complexes c ON c.id = p.complex_id
           LEFT JOIN tenancy_parties tp ON tp.tenancy_id = sr.tenancy_id
             AND EXISTS (SELECT 1 FROM tenancies t WHERE t.id = sr.tenancy_id AND t.status NOT IN ('move_in_pending', 'voided'))
           WHERE sr.requester_account_id = $1 OR sr.property_id IN ${OWNED_FLATS} OR tp.person_id = $2
           ORDER BY sr.created_at DESC`,
          [session.accountId, session.personId]
        );

    return NextResponse.json({ requests: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await req.json();
    if (body?.action === "triage") {
      const { db, session } = await requireAdmin();
      const parsed = schema.safeParse(body);
      if (!parsed.success || parsed.data.action !== "triage") {
        throw new ApiError(422, "VALIDATION_ERROR", "Invalid triage payload.");
      }
      const res = await triageServiceRequest(db, {
        requestId: parsed.data.requestId,
        priority: parsed.data.priority,
        liability: parsed.data.liability,
        liabilityReason: parsed.data.liabilityReason,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId });
    }

    if (body?.action === "not_fixed") {
      const { db, session } = await requireSession();
      const requestId = z.string().uuid().safeParse(body.requestId);
      if (!requestId.success) throw new ApiError(422, "VALIDATION_ERROR", "Invalid repair.");
      await reopenAsTenant(db, { requestId: requestId.data, personId: session.personId, actorAccountId: session.accountId, correlationId });
      return NextResponse.json({ ok: true, correlationId });
    }

    if (body?.action === "reopen") {
      const { db, session } = await requireAdmin();
      const parsed = schema.safeParse(body);
      if (!parsed.success || parsed.data.action !== "reopen") {
        throw new ApiError(422, "VALIDATION_ERROR", "Invalid reopen payload.");
      }
      await reopenServiceRequest(db, {
        requestId: parsed.data.requestId,
        reason: parsed.data.reason,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ok: true, correlationId });
    }

    if (body?.action === "close") {
      const { db, session } = await requireAdmin();
      const parsed = schema.safeParse(body);
      if (!parsed.success || parsed.data.action !== "close") {
        throw new ApiError(422, "VALIDATION_ERROR", "Invalid close payload.");
      }
      await closeServiceRequest(db, {
        requestId: parsed.data.requestId,
        resolutionNotes: parsed.data.resolutionNotes,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ok: true, correlationId });
    }

    const { db, session } = await requireSession();
    const parsed = schema.safeParse({ action: "create", ...body });
    if (!parsed.success || parsed.data.action !== "create") {
      throw new ApiError(422, "VALIDATION_ERROR", "Invalid service request payload.");
    }

    const res = await createServiceRequest(db, {
      propertyId: parsed.data.propertyId,
      tenancyId: parsed.data.tenancyId,
      requesterAccountId: session.accountId,
      category: parsed.data.category,
      description: parsed.data.description,
      priority: parsed.data.priority,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "OPEN_WORK_ORDERS_EXIST") {
      return jsonError(new ApiError(409, "OPEN_WORK_ORDERS_EXIST", "All child work orders must pass QA before closing."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
