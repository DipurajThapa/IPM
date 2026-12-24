import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-guard";
import { createComplex } from "@/lib/properties";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const complexSchema = z.object({
  name: z.string().min(2).max(120),
  locality: z.string().min(2).max(80),
  city: z.string().max(80).optional(),
  addressLine: z.string().min(4).max(200),
  pincode: z.string().max(12).optional(),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db } = await requireAdmin();
    const res = await db.query(
      `SELECT id, name, locality, city, address_line, pincode, service_area_active
       FROM complexes ORDER BY name ASC`
    );
    return NextResponse.json({ complexes: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = complexSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid complex.");
    }
    const res = await createComplex(db, {
      ...parsed.data,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
