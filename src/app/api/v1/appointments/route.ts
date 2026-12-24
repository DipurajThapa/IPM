import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/lib/session-guard";
import { scheduleAppointment } from "@/lib/rentals";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const createSchema = z.object({
  listingId: z.string().uuid().optional(),
  propertyId: z.string().uuid().optional(),
  appointmentType: z.enum(["viewing", "inspection", "work_order_visit"]).default("viewing"),
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(7).max(20).optional(),
  startAt: z.string().min(10),
  endAt: z.string().min(10),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT a.*, c.name AS complex_name, per.full_name AS party_name
       FROM appointments a
       JOIN properties p ON p.id = a.property_id
       JOIN complexes c ON c.id = p.complex_id
       LEFT JOIN persons per ON per.id = a.party_person_id
       ORDER BY a.start_at DESC LIMIT 100`
    );
    return NextResponse.json({ appointments: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid appointment input.");
    }

    const db = await getDb();
    let propertyId: string | undefined;

    if (parsed.data.propertyId) {
      await requireAdmin();
      propertyId = parsed.data.propertyId;
    } else if (parsed.data.listingId) {
      const lRes = await db.query<{ property_id: string; publication_state: string }>(
        `SELECT property_id, publication_state FROM listings WHERE id = $1 LIMIT 1`,
        [parsed.data.listingId]
      );
      if (!lRes.rows[0] || lRes.rows[0].publication_state !== "published") {
        throw new ApiError(404, "NOT_FOUND", "Published listing not found.");
      }
      propertyId = lRes.rows[0].property_id;
    }

    if (!propertyId) {
      throw new ApiError(422, "VALIDATION_ERROR", "listingId or propertyId is required.");
    }

    let partyPersonId: string | null = null;
    if (parsed.data.fullName && (parsed.data.email || parsed.data.phone)) {
      const existing = parsed.data.email
        ? await db.query<{ id: string }>(
            `SELECT id FROM persons WHERE LOWER(email) = LOWER($1) AND status = 'active' LIMIT 1`,
            [parsed.data.email]
          )
        : { rows: [] as { id: string }[] };
      if (existing.rows[0]) {
        partyPersonId = existing.rows[0].id;
      } else {
        const ins = await db.query<{ id: string }>(
          `INSERT INTO persons (full_name, email, phone) VALUES ($1, $2, $3) RETURNING id`,
          [parsed.data.fullName, parsed.data.email ?? null, parsed.data.phone ?? null]
        );
        partyPersonId = ins.rows[0].id;
      }
    }

    const res = await scheduleAppointment(db, {
      appointmentType: parsed.data.appointmentType,
      propertyId,
      partyPersonId,
      startAt: parsed.data.startAt,
      endAt: parsed.data.endAt,
      correlationId,
    });

    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "APPOINTMENT_CONFLICT") {
      return jsonError(new ApiError(409, "APPOINTMENT_CONFLICT", "Selected viewing slot overlaps an existing booking."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
