import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import { ApiError, getCorrelationId, jsonError } from "@/lib/api-helpers";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = getCorrelationId(req);
  try {
    const { id } = await context.params;
    const { db, session } = await requireSession();
    const isAdmin = await hasScopedAccess(db, session.accountId, ["admin"]);
    const isOwner = await hasScopedAccess(db, session.accountId, ["owner", "owner_rep"], {
      scopeType: "property",
      scopeId: id,
    });

    if (!isAdmin && !isOwner) {
      throw new ApiError(403, "FORBIDDEN", "Access denied to property record.");
    }

    const propRes = await db.query(
      `SELECT p.*, c.name AS complex_name, c.locality
       FROM properties p JOIN complexes c ON c.id = p.complex_id
       WHERE p.id = $1 LIMIT 1`,
      [id]
    );
    if (!propRes.rows[0]) {
      throw new ApiError(404, "NOT_FOUND", "Property not found.");
    }

    const ownerships = await db.query(
      `SELECT o.*, per.full_name, per.email
       FROM ownerships o JOIN persons per ON per.id = o.person_id
       WHERE o.property_id = $1 ORDER BY o.created_at DESC`,
      [id]
    );

    const agreements = await db.query(
      `SELECT * FROM management_agreements WHERE property_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    const inspections = await db.query(
      `SELECT * FROM inspections WHERE property_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    return NextResponse.json({
      property: propRes.rows[0],
      ownerships: ownerships.rows,
      agreements: agreements.rows,
      inspections: inspections.rows,
      correlationId,
    });
  } catch (err) {
    return jsonError(err, correlationId);
  }
}
