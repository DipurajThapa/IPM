import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/lib/session-guard";
import { acceptApplicationAndReserve, submitApplication } from "@/lib/rentals";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const submitSchema = z.object({
  action: z.literal("submit").optional(),
  listingId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional(),
  proposedRentPaise: z.number().int().positive(),
  proposedMoveIn: z.string().min(8),
  consentGiven: z.literal(true),
});

const decideSchema = z.object({
  action: z.literal("decide"),
  applicationId: z.string().uuid(),
  decision: z.enum(["accept", "reject"]),
  reason: z.string().optional(),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT a.*, per.full_name AS applicant_name, per.email AS applicant_email,
              l.headline AS listing_headline, c.name AS complex_name
       FROM applications a
       JOIN persons per ON per.id = a.applicant_person_id
       JOIN listings l ON l.id = a.listing_id
       JOIN properties p ON p.id = a.property_id
       JOIN complexes c ON c.id = p.complex_id
       ORDER BY a.created_at DESC LIMIT 100`
    );
    return NextResponse.json({ applications: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await req.json();

    if (body?.action === "decide") {
      const { db, session } = await requireAdmin();
      const parsed = decideSchema.safeParse(body);
      if (!parsed.success) {
        throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid decision payload.");
      }
      if (parsed.data.decision === "accept") {
        await acceptApplicationAndReserve(db, {
          applicationId: parsed.data.applicationId,
          decidedByAccountId: session.accountId,
          correlationId,
        });
      } else {
        await db.query(
          `UPDATE applications SET status = 'rejected', decision_reason = $2, decided_by = $3, version = version + 1, updated_at = NOW() WHERE id = $1`,
          [parsed.data.applicationId, parsed.data.reason ?? "Declined", session.accountId]
        );
      }
      return NextResponse.json({ ok: true, correlationId });
    }

    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid application input.");
    }

    const db = await getDb();
    const existing = await db.query<{ id: string }>(
      `SELECT id FROM persons WHERE LOWER(email) = LOWER($1) AND status = 'active' LIMIT 1`,
      [parsed.data.email]
    );
    let applicantPersonId: string;
    if (existing.rows[0]) {
      applicantPersonId = existing.rows[0].id;
    } else {
      const ins = await db.query<{ id: string }>(
        `INSERT INTO persons (full_name, email, phone) VALUES ($1, $2, $3) RETURNING id`,
        [parsed.data.fullName, parsed.data.email, parsed.data.phone ?? null]
      );
      applicantPersonId = ins.rows[0].id;
    }

    const res = await submitApplication(db, {
      listingId: parsed.data.listingId,
      applicantPersonId,
      proposedRentPaise: parsed.data.proposedRentPaise,
      proposedMoveIn: parsed.data.proposedMoveIn,
      consentGiven: true,
      correlationId,
    });

    return NextResponse.json({ ...res, applicantPersonId, correlationId }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "RESERVATION_CONFLICT") {
      return jsonError(new ApiError(409, "RESERVATION_CONFLICT", "Property already has an active accepted reservation."), correlationId);
    }
    if (err instanceof Error && err.message === "LISTING_NOT_AVAILABLE") {
      return jsonError(new ApiError(422, "LISTING_NOT_AVAILABLE", "Listing is not published."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
