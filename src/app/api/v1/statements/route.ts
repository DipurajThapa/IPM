import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session-guard";
import { hasScopedAccess } from "@/lib/auth";
import { getCorrelationId, jsonError } from "@/lib/api-helpers";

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

