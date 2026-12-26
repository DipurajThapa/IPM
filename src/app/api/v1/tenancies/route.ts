import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import {
  activateTenancy,
  processTenancyExit,
  recordAndReconcilePayment,
  recordTenancyNotice,
  reversePayment,
} from "@/lib/tenancy-finance";
import { calendarDay } from "@/lib/dates";
import { OWNED_FLATS } from "@/lib/owner-decisions";
import { chargeRent, CURRENT_RENT, proposeRenewal } from "@/lib/rent";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("activate"),
    propertyId: z.string().uuid(),
    applicationId: z.string().uuid().optional().nullable(),
    primaryTenantPersonId: z.string().uuid(),
    agreementDocumentId: z.string().uuid(),
    moveInInspectionId: z.string().uuid(),
    startDate: calendarDay,
    endDate: calendarDay,
    monthlyRentPaise: z.number().int().positive(),
    securityDepositPaise: z.number().int().nonnegative(),
  }),
  z.object({
    action: z.literal("charge"),
    tenancyId: z.string().uuid(),
    periodKey: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  }),
  z.object({
    action: z.literal("pay"),
    tenancyId: z.string().uuid(),
    propertyId: z.string().uuid(),
    chargeId: z.string().uuid(),
    providerTxnRef: z.string().min(3),
    amountPaise: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("reverse"),
    paymentId: z.string().uuid(),
    reason: z.string().min(2),
  }),
  z.object({
    action: z.literal("notice"),
    tenancyId: z.string().uuid(),
    reason: z.string().min(2),
  }),
  z.object({
    action: z.literal("renew"),
    tenancyId: z.string().uuid(),
    newEndDate: calendarDay,
    newMonthlyRentPaise: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("exit"),
    tenancyId: z.string().uuid(),
    moveOutInspectionId: z.string().uuid(),
    keysReturned: z.literal(true),
    approvedDeductionsPaise: z.number().int().nonnegative(),
    disputedPaise: z.number().int().nonnegative().optional(),
  }),
]);

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireSession();
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);

    const tenancies = isAdmin
      ? await db.query(
          `SELECT t.*, p.private_unit_ref, c.name AS complex_name, per.full_name AS tenant_name
           FROM tenancies t
           JOIN properties p ON p.id = t.property_id
           JOIN complexes c ON c.id = p.complex_id
           LEFT JOIN tenancy_parties tp ON tp.tenancy_id = t.id AND tp.party_role = 'primary_tenant'
           LEFT JOIN persons per ON per.id = tp.person_id
           ORDER BY t.created_at DESC LIMIT 100`
        )
      : await db.query(
          `SELECT DISTINCT t.id, t.property_id, t.start_date::text AS start_date, t.end_date::text AS end_date, ${CURRENT_RENT}::bigint AS monthly_rent_paise,
                  t.security_deposit_paise, t.status, c.name AS complex_name, c.locality, t.created_at, t.agreement_document_id,
                  EXISTS (SELECT 1 FROM tenancy_parties me WHERE me.tenancy_id = t.id AND me.person_id = $2) AS lives_here,
                  (SELECT r.new_rent_paise FROM tenancy_renewals r WHERE r.tenancy_id = t.id AND r.status = 'approved' AND r.starts_on > (NOW() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY r.starts_on LIMIT 1) AS next_rent_paise,
                  (SELECT r.starts_on::text FROM tenancy_renewals r WHERE r.tenancy_id = t.id AND r.status = 'approved' AND r.starts_on > (NOW() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY r.starts_on LIMIT 1) AS next_rent_from,
                  COALESCE(dep.received_paise, 0)::bigint AS deposit_received_paise, COALESCE(dep.approved_deductions_paise, 0)::bigint AS deposit_deducted_paise,
                  COALESCE(dep.disputed_paise, 0)::bigint AS deposit_disputed_paise, COALESCE(dep.refunded_paise, 0)::bigint AS deposit_to_return_paise, COALESCE(dep.advance_due_back_paise, 0)::bigint AS advance_due_back_paise, COALESCE(dep.unused_rent_paise, 0)::bigint AS unused_rent_paise, dep.unused_rent_status
           FROM tenancies t
           JOIN properties p ON p.id = t.property_id
           JOIN complexes c ON c.id = p.complex_id
           LEFT JOIN deposit_obligations dep ON dep.tenancy_id = t.id
           LEFT JOIN tenancy_parties tp ON tp.tenancy_id = t.id AND t.status NOT IN ('move_in_pending', 'voided')
           WHERE tp.person_id = $2 OR t.property_id IN ${OWNED_FLATS}
           ORDER BY t.created_at DESC`,
          [session.accountId, session.personId]
        );

    const charges = isAdmin
      ? await db.query(`SELECT * FROM charges ORDER BY due_date DESC LIMIT 100`)
      : await db.query(
          `SELECT DISTINCT ch.id, ch.tenancy_id, ch.category, ch.period_key, ch.amount_paise, ch.status, ch.due_date::text AS due_date, COALESCE((SELECT SUM(pa.allocated_paise) FROM payment_allocations pa WHERE pa.charge_id = ch.id AND NOT pa.is_reversed), 0)::bigint AS paid_paise
           FROM charges ch
           JOIN tenancies t ON t.id = ch.tenancy_id
           LEFT JOIN tenancy_parties tp ON tp.tenancy_id = t.id AND t.status NOT IN ('move_in_pending', 'voided')
           WHERE (tp.person_id = $2 OR t.property_id IN ${OWNED_FLATS}) AND ch.status <> 'waived'
           ORDER BY due_date DESC`,
          [session.accountId, session.personId]
        );

    return NextResponse.json({
      tenancies: tenancies.rows,
      charges: charges.rows,
      correlationId,
    });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid tenancy action.");
    }

    const d = parsed.data;
    if (d.action === "activate") {
      const res = await activateTenancy(db, {
        ...d,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: 201 });
    }
    if (d.action === "charge") {
      const res = await chargeRent(db, {
        ...d,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: res.created ? 201 : 200 });
    }
    if (d.action === "pay") {
      const res = await recordAndReconcilePayment(db, {
        ...d,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId }, { status: res.duplicate ? 200 : 201 });
    }
    if (d.action === "reverse") {
      await reversePayment(db, {
        ...d,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ok: true, correlationId });
    }
    if (d.action === "notice") {
      await recordTenancyNotice(db, {
        ...d,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ok: true, correlationId });
    }
    if (d.action === "renew") {
      const res = await proposeRenewal(db, {
        ...d,
        actorAccountId: session.accountId,
        correlationId,
      });
      return NextResponse.json({ ...res, correlationId });
    }

    const res = await processTenancyExit(db, {
      ...d,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId });
  } catch (err) {
    if (err instanceof Error && err.message === "OVERLAPPING_TENANCY_CONFLICT") {
      return jsonError(new ApiError(409, "OVERLAPPING_TENANCY_CONFLICT", "Property already has an active tenancy."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
