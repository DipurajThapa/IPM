import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { hasScopedAccess, resolveSession } from "@/lib/auth";
import { createPropertyDraft } from "@/lib/properties";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const createPropertySchema = z.object({
  complexId: z.string().uuid(),
  blockTower: z.string().max(40).optional().nullable(),
  privateUnitRef: z.string().max(40).optional().nullable(),
  floorNumber: z.number().int().min(-2).max(100).optional().nullable(),
  bhk: z.number().int().min(1).max(10),
  carpetAreaSqft: z.number().int().positive().optional().nullable(),
  furnishing: z.enum(["unfurnished", "semi_furnished", "fully_furnished"]).optional(),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const cookieStore = await cookies();
    const db = await getDb();
    const session = await resolveSession(db, cookieStore.get("ipm_session")?.value);
    if (!session) throw new ApiError(401, "UNAUTHORIZED", "Authentication required.");

    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);
    if (isAdmin) {
      const res = await db.query(
        `SELECT p.id, c.name AS complex_name, c.locality, p.block_tower, p.private_unit_ref,
                p.bhk, p.occupancy_status, p.readiness_status, p.version, p.created_at
         FROM properties p
         JOIN complexes c ON c.id = p.complex_id
         ORDER BY p.created_at DESC
         LIMIT 100`
      );
      return NextResponse.json({ properties: res.rows, correlationId });
    }

    // Scoped owner/owner_rep view: only properties linked to their person_id
    const res = await db.query(
      `SELECT p.id, c.name AS complex_name, c.locality, p.block_tower, p.private_unit_ref,
              p.bhk, p.occupancy_status, p.readiness_status, p.version, p.created_at
       FROM properties p
       JOIN complexes c ON c.id = p.complex_id
       JOIN ownerships o ON o.property_id = p.id
       WHERE o.person_id = $1 AND o.verification_status = 'verified'
       ORDER BY p.created_at DESC`,
      [session.personId]
    );
    return NextResponse.json({ properties: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const cookieStore = await cookies();
    const db = await getDb();
    const session = await resolveSession(db, cookieStore.get("ipm_session")?.value);
    if (!session) throw new ApiError(401, "UNAUTHORIZED", "Authentication required.");
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);
    if (!isAdmin) throw new ApiError(403, "FORBIDDEN", "Admin access required.");

    const body = await req.json();
    const parsed = createPropertySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid property input.");
    }

    const res = await createPropertyDraft(db, {
      ...parsed.data,
      actorAccountId: session.accountId,
      correlationId,
    });

    return NextResponse.json({ propertyId: res.propertyId, correlationId }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "DUPLICATE_UNIT_IN_COMPLEX") {
      return jsonError(new ApiError(409, "CONFLICT", "Active unit already exists in this complex."), correlationId);
    }
    return jsonError(err, correlationId);
  }
}
