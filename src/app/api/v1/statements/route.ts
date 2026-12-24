import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import { generateOwnerStatement } from "@/lib/service-ops";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

const genSchema = z.object({
  propertyId: z.string().uuid(),
  ownerPersonId: z.string().uuid(),
  periodKey: z.string().min(4),
  managementFeePercent: z.number().min(0).max(50),
});

export async function GET(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireSession();
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);

    const res = isAdmin
      ? await db.query(
          `SELECT os.*, per.full_name AS owner_name, c.name AS complex_name
           FROM owner_statements os
           JOIN persons per ON per.id = os.owner_person_id
           JOIN properties p ON p.id = os.property_id
           JOIN complexes c ON c.id = p.complex_id
           ORDER BY os.created_at DESC LIMIT 100`
        )
      : await db.query(
          `SELECT os.*, c.name AS complex_name
           FROM owner_statements os
           JOIN properties p ON p.id = os.property_id
           JOIN complexes c ON c.id = p.complex_id
           WHERE os.owner_person_id = $1
           ORDER BY os.created_at DESC`,
          [session.personId]
        );

    return NextResponse.json({ statements: res.rows, correlationId });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}

export async function POST(req: Request) {
  const correlationId = getCorrelationId(req);
  try {
    const { db, session } = await requireAdmin();
    const body = await req.json();
    const parsed = genSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid statement payload.");
    }
    const res = await generateOwnerStatement(db, {
      ...parsed.data,
      actorAccountId: session.accountId,
      correlationId,
    });
    return NextResponse.json({ ...res, correlationId }, { status: 201 });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
